import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getDatabase } from '@/lib/mongodb';
import { getAuthUser } from '@/lib/auth';

// GET /api/course?domain=Data+Science
// Authenticated endpoint — verifies enrollment and strips quiz answer keys (correctIndex)
export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthUser();
    if (!auth) {
      return NextResponse.json({ success: false, message: 'Unauthorized.' }, { status: 401 });
    }

    const domain = req.nextUrl.searchParams.get('domain');
    if (!domain) return NextResponse.json({ success: false, message: 'domain param required.' }, { status: 400 });

    const db   = await getDatabase();
    const user = await db.collection('users').findOne(
      { _id: new ObjectId(auth.userId) },
      { projection: { domain: 1, resumeverify: 1, linkedinVerified: 1, steps: 1, quizStatus: 1 } },
    );

    if (!user || user.resumeverify === false || user.domain !== domain) {
      return NextResponse.json({ success: false, message: 'Forbidden for this course domain.' }, { status: 403 });
    }

    const course = await db.collection('CompanyInternships').findOne({ name: domain });
    if (!course) {
      return NextResponse.json({
        success: false,
        message: `No course found for domain "${domain}". Ask admin to add it in Company Internships.`,
      }, { status: 404 });
    }

    const liVerified = user.linkedinVerified === true || user.linkedinVerified === 'approved';
    const steps = (user.steps ?? {}) as Record<string, boolean | undefined>;
    const quizStatus = (user.quizStatus ?? {}) as Record<string, { passed?: boolean } | undefined>;

    const rawWeeks = Array.isArray(course.weeks) ? course.weeks : [];
    const safeWeeks = rawWeeks.map((w: Record<string, unknown>, idx: number) => {
      const weekNum = typeof w.week === 'number' ? w.week : idx + 1;
      const stepUnlocked = liVerified && (weekNum === 1 || steps[`step${weekNum - 1}`] === true);
      const quizPassed = quizStatus[`week_${weekNum}`]?.passed === true;

      const rawQs = Array.isArray(w.quizQuestions) ? w.quizQuestions : [];
      const safeQuizQuestions = stepUnlocked
        ? rawQs.map((q: Record<string, unknown>) => ({
            question: q.question,
            options: q.options,
            timerSeconds: q.timerSeconds,
          }))
        : [];

      return {
        week: weekNum,
        deadlineDays: w.deadlineDays,
        keyFeatures: w.keyFeatures,
        whatYouLearn: w.whatYouLearn,
        projectTitle: w.projectTitle,
        projectDescription: w.projectDescription,
        tutorialUrl: stepUnlocked ? w.tutorialUrl : '',
        embedUrl: stepUnlocked ? w.embedUrl : '',
        projectGuidance: stepUnlocked && quizPassed ? w.projectGuidance : '',
        quizQuestions: safeQuizQuestions,
      };
    });

    return NextResponse.json({ success: true, weeks: safeWeeks, courseName: course.name });
  } catch (e) {
    console.error('[GET /api/course]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
