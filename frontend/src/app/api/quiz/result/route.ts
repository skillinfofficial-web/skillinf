import { NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getDatabase } from '@/lib/mongodb';
import { getAuthUser } from '@/lib/auth';

const PASS_THRESHOLD = 60;

export async function POST(req: Request) {
  try {
    const auth = await getAuthUser();
    if (!auth) return NextResponse.json({ success: false, message: 'Unauthorized.' }, { status: 401 });

    const body = await req.json() as { week: number; answers: (number | null)[] };
    const { week, answers } = body;

    if (typeof week !== 'number' || !Number.isInteger(week) || week < 1 || week > 4) {
      return NextResponse.json({ success: false, message: 'Invalid week.' }, { status: 400 });
    }
    if (!Array.isArray(answers)) {
      return NextResponse.json({ success: false, message: 'Answers array is required.' }, { status: 400 });
    }

    const db  = await getDatabase();
    const now = new Date();
    const weekKey = `week_${week}`;

    const existing = await db.collection('users').findOne(
      { _id: new ObjectId(auth.userId) },
      {
        projection: {
          domain: 1,
          linkedinVerified: 1,
          steps: 1,
          [`quizStatus.${weekKey}.passed`]: 1,
          [`quizStatus.${weekKey}.passedAt`]: 1,
          [`quizStatus.${weekKey}.attempts`]: 1,
        },
      },
    );

    if (!existing) {
      return NextResponse.json({ success: false, message: 'User not found.' }, { status: 404 });
    }

    const liVerified = existing.linkedinVerified === true || existing.linkedinVerified === 'approved';
    const steps = (existing.steps ?? {}) as Record<string, boolean | undefined>;
    if (!liVerified || (week > 1 && !steps[`step${week - 1}`])) {
      return NextResponse.json({ success: false, message: 'Complete prerequisite steps first.' }, { status: 403 });
    }

    const course = await db.collection('CompanyInternships').findOne({ name: existing.domain });
    const weekDoc = (course?.weeks as { week: number; quizQuestions?: { correctIndex: number }[] }[] | undefined)
      ?.find(w => w.week === week);
    const qs = weekDoc?.quizQuestions ?? [];
    if (qs.length === 0) {
      return NextResponse.json({ success: false, message: 'Quiz not configured for this week.' }, { status: 404 });
    }

    let correctCount = 0;
    for (let i = 0; i < qs.length; i++) {
      if (answers[i] === qs[i].correctIndex) correctCount++;
    }
    const score = Math.round((correctCount / qs.length) * 100);
    const passed = score >= PASS_THRESHOLD;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const currentWeekData = (existing.quizStatus as any)?.[weekKey];
    const alreadyPassed   = currentWeekData?.passed === true;
    const prevAttempts    = typeof currentWeekData?.attempts === 'number' ? currentWeekData.attempts : 0;

    const updateFields: Record<string, unknown> = {
      [`quizStatus.${weekKey}.score`]:         score,
      [`quizStatus.${weekKey}.attempts`]:      prevAttempts + 1,
      [`quizStatus.${weekKey}.lastAttemptAt`]: now,
      updatedAt:    now,
      updatedAtIST: now.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: true,
      }),
    };

    if (passed) {
      updateFields[`quizStatus.${weekKey}.passed`]   = true;
      updateFields[`quizStatus.${weekKey}.passedAt`] = alreadyPassed
        ? currentWeekData.passedAt
        : now;
    } else if (!alreadyPassed) {
      updateFields[`quizStatus.${weekKey}.passed`] = false;
    }

    await db.collection('users').updateOne(
      { _id: new ObjectId(auth.userId) },
      { $set: updateFields }
    );

    return NextResponse.json({
      success: true,
      passed,
      score,
      correctCount,
      totalQuestions: qs.length,
      alreadyPassed,
    });
  } catch (e) {
    console.error('[POST /api/quiz/result]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
