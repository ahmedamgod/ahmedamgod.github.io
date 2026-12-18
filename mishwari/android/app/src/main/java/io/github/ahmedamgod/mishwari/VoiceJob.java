package io.github.ahmedamgod.mishwari;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Runs when the phone is online again: writes the waiting money voice notes (Voice.processAll). */
public class VoiceJob extends JobService {
    @Override public boolean onStartJob(JobParameters p) {
        new Thread(() -> { Voice.processAll(getApplicationContext()); jobFinished(p, false); }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return true; }
}
