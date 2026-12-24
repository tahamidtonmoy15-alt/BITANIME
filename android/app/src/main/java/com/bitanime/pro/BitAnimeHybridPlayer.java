package com.bitanime.pro;

import android.app.Activity;
import android.content.Context;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.view.LayoutInflater;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.SeekBar;
import android.widget.TextView;

import androidx.annotation.OptIn;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackParameters;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.PlayerView;

import java.util.Locale;
import java.util.Map;

public class BitAnimeHybridPlayer {
    public interface ProgressListener {
        void onProgress(long posMs, long durMs, boolean isPlaying);
        void onClosed();
    }

    private static final int VIEW_HIDDEN = 0;
    private static final int VIEW_PORTRAIT = 1;
    private static final int VIEW_FULLSCREEN = 2;

    private final Activity activity;
    private final FrameLayout container;
    private final ProgressListener listener;
    private final Handler handler = new Handler(Looper.getMainLooper());

    private View rootView;
    private PlayerView playerView;
    private View topOverlay;
    private View bottomOverlay;
    private TextView titleView;
    private TextView posText;
    private TextView durText;
    private TextView gestureHud;
    private ProgressBar loadingSpinner;
    private SeekBar seekBar;
    private Button playPauseBtn;
    private Button speedBtn;
    private Button fullscreenBtn;

    private ExoPlayer exoPlayer;
    private int viewMode = VIEW_HIDDEN;
    private boolean controlsVisible = true;
    private boolean userSeeking = false;
    private float currentSpeed = 1.0f;
    private long gestureBlockUntilMs = 0L;
    private float gestureStartX = 0f;
    private float gestureStartY = 0f;
    private int gestureMode = 0; // 0=none, 1=seek, 2=brightness, 3=volume
    private long gestureSeekBasePos = 0L;

    // Item 6: double-tap +/-10s seek. Two ACTION_DOWNs within 350ms on the
    // same half (left = -10s, right = +10s). The single-tap controls toggle
    // is delayed by the same 350ms window and cancelled when a second tap
    // arrives, so a double tap never also toggles the controls.
    private static final long DOUBLE_TAP_WINDOW_MS = 350L;
    private static final long DOUBLE_TAP_SEEK_MS = 10_000L;
    private long lastTapDownMs = 0L;
    private float lastTapDownX = 0f;
    private boolean doubleTapConsumed = false;
    private final Runnable singleTapToggleTask = () -> {
        setControlsVisible(!controlsVisible);
        if (controlsVisible) scheduleAutoHide();
    };
    private final Runnable hideHudTask = () -> gestureHud.setVisibility(View.GONE);

    private final Runnable autoHideTask = () -> setControlsVisible(false);
    private final Runnable progressTicker = new Runnable() {
        @Override
        public void run() {
            if (exoPlayer != null && viewMode != VIEW_HIDDEN) {
                long pos = Math.max(0L, exoPlayer.getCurrentPosition());
                long dur = Math.max(0L, exoPlayer.getDuration());
                if (!userSeeking && dur > 0L) {
                    seekBar.setMax((int) dur);
                    seekBar.setProgress((int) pos);
                }
                posText.setText(formatTime(pos));
                durText.setText(dur > 0L ? formatTime(dur) : "--:--");
                playPauseBtn.setText(exoPlayer.isPlaying() ? "Pause" : "Play");
                if (listener != null) listener.onProgress(pos, dur, exoPlayer.isPlaying());
                handler.postDelayed(this, 500L);
            }
        }
    };

    public BitAnimeHybridPlayer(Activity activity, FrameLayout container, ProgressListener listener) {
        this.activity = activity;
        this.container = container;
        this.listener = listener;
        initViews();
    }

    private void initViews() {
        rootView = LayoutInflater.from(activity).inflate(R.layout.view_bitanime_hybrid_player, container, false);
        rootView.setVisibility(View.GONE);
        container.addView(rootView);

        playerView = rootView.findViewById(R.id.hybridPlayerView);
        topOverlay = rootView.findViewById(R.id.hybridTopOverlay);
        bottomOverlay = rootView.findViewById(R.id.hybridBottomOverlay);
        titleView = rootView.findViewById(R.id.hybridTitleText);
        posText = rootView.findViewById(R.id.hybridPosText);
        durText = rootView.findViewById(R.id.hybridDurText);
        gestureHud = rootView.findViewById(R.id.hybridGestureHud);
        loadingSpinner = rootView.findViewById(R.id.hybridLoadingSpinner);
        seekBar = rootView.findViewById(R.id.hybridSeekBar);
        playPauseBtn = rootView.findViewById(R.id.hybridPlayPauseBtn);
        speedBtn = rootView.findViewById(R.id.hybridSpeedBtn);
        fullscreenBtn = rootView.findViewById(R.id.hybridFullscreenBtn);
        Button closeBtn = rootView.findViewById(R.id.hybridCloseBtn);

        playPauseBtn.setOnClickListener(v -> {
            if (exoPlayer == null) return;
            if (exoPlayer.isPlaying()) exoPlayer.pause();
            else exoPlayer.play();
            scheduleAutoHide();
        });

        speedBtn.setOnClickListener(v -> {
            float[] speeds = new float[]{1.0f, 1.25f, 1.5f, 2.0f, 0.75f};
            int next = 0;
            for (int i = 0; i < speeds.length; i++) {
                if (Math.abs(speeds[i] - currentSpeed) < 0.05f) {
                    next = (i + 1) % speeds.length;
                    break;
                }
            }
            currentSpeed = speeds[next];
            speedBtn.setText(currentSpeed + "x");
            if (exoPlayer != null) exoPlayer.setPlaybackParameters(new PlaybackParameters(currentSpeed));
            scheduleAutoHide();
        });

        fullscreenBtn.setOnClickListener(v -> {
            if (viewMode == VIEW_FULLSCREEN) {
                activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
                applyViewMode(VIEW_PORTRAIT);
            } else {
                activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                applyViewMode(VIEW_FULLSCREEN);
            }
        });

        closeBtn.setOnClickListener(v -> closePlayer());

        seekBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar sb, int progress, boolean fromUser) {
                if (fromUser) posText.setText(formatTime(progress));
            }
            @Override
            public void onStartTrackingTouch(SeekBar sb) {
                userSeeking = true;
                handler.removeCallbacks(autoHideTask);
            }
            @Override
            public void onStopTrackingTouch(SeekBar sb) {
                userSeeking = false;
                if (exoPlayer != null) exoPlayer.seekTo(sb.getProgress());
                scheduleAutoHide();
            }
        });

        setupGestures();
    }

    private void setupGestures() {
        playerView.setOnTouchListener((v, event) -> {
            int w = Math.max(1, v.getWidth());
            int h = Math.max(1, v.getHeight());
            int action = event.getActionMasked();
            if (action == MotionEvent.ACTION_DOWN) {
                gestureStartX = event.getX();
                gestureStartY = event.getY();
                gestureMode = 0;
                gestureSeekBasePos = exoPlayer != null ? exoPlayer.getCurrentPosition() : 0L;
                // Double-tap check: second DOWN within the window, same half.
                long now = System.currentTimeMillis();
                boolean sameHalf = (event.getX() < w * 0.5f) == (lastTapDownX < w * 0.5f);
                if (lastTapDownMs != 0L && now - lastTapDownMs <= DOUBLE_TAP_WINDOW_MS && sameHalf) {
                    handler.removeCallbacks(singleTapToggleTask);
                    lastTapDownMs = 0L;
                    doubleTapConsumed = true;
                    doubleTapSeek(event.getX() < w * 0.5f);
                } else {
                    lastTapDownMs = now;
                    lastTapDownX = event.getX();
                }
                return true;
            } else if (action == MotionEvent.ACTION_MOVE && event.getPointerCount() == 1) {
                if (System.currentTimeMillis() < gestureBlockUntilMs) return true;
                float edgeY = dp(48);
                float edgeX = dp(24);
                if (gestureStartY < edgeY || gestureStartY > h - edgeY || gestureStartX < edgeX || gestureStartX > w - edgeX) {
                    return true;
                }
                float dx = event.getX() - gestureStartX;
                float dy = gestureStartY - event.getY();
                if (gestureMode == 0 && (Math.abs(dx) > dp(24) || Math.abs(dy) > dp(24))) {
                    if (Math.abs(dx) > Math.abs(dy) * 1.45f) gestureMode = 1;
                    else gestureMode = (gestureStartX < w * 0.5f) ? 2 : 3;
                    // A drag is not a tap: cancel any pending single-tap toggle.
                    handler.removeCallbacks(singleTapToggleTask);
                }
                if (gestureMode == 1 && exoPlayer != null) {
                    long deltaMs = (long) ((dx / w) * 90_000L);
                    long dur = Math.max(1L, exoPlayer.getDuration());
                    long target = Math.max(0L, Math.min(dur, gestureSeekBasePos + deltaMs));
                    exoPlayer.seekTo(target);
                    showHud("Seek " + formatTime(target));
                } else if (gestureMode == 2) {
                    WindowManager.LayoutParams lp = activity.getWindow().getAttributes();
                    float cur = lp.screenBrightness < 0 ? 0.5f : lp.screenBrightness;
                    float next = Math.max(0.05f, Math.min(1.0f, cur + (dy / h) * 0.6f));
                    lp.screenBrightness = next;
                    activity.getWindow().setAttributes(lp);
                    gestureStartY = event.getY();
                    showHud("Brightness " + Math.round(next * 100) + "%");
                } else if (gestureMode == 3) {
                    AudioManager am = (AudioManager) activity.getSystemService(Context.AUDIO_SERVICE);
                    if (am != null) {
                        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                        int cur = am.getStreamVolume(AudioManager.STREAM_MUSIC);
                        int step = Math.round((dy / h) * max);
                        if (step != 0) {
                            int nv = Math.max(0, Math.min(max, cur + step));
                            am.setStreamVolume(AudioManager.STREAM_MUSIC, nv, 0);
                            gestureStartY = event.getY();
                            showHud("Volume " + Math.round((nv * 100f) / Math.max(1, max)) + "%");
                        }
                    }
                }
                return true;
            } else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                if (action == MotionEvent.ACTION_CANCEL) {
                    handler.removeCallbacks(singleTapToggleTask);
                    gestureHud.setVisibility(View.GONE);
                    gestureMode = 0;
                    doubleTapConsumed = false;
                    return true;
                }
                if (doubleTapConsumed) {
                    // Second tap of a double tap: HUD stays briefly, then hides.
                    // No controls toggle for a double tap.
                    doubleTapConsumed = false;
                    handler.removeCallbacks(hideHudTask);
                    handler.postDelayed(hideHudTask, 800L);
                    gestureMode = 0;
                    return true;
                }
                gestureHud.setVisibility(View.GONE);
                if (gestureMode == 0) {
                    // Single tap: delay the toggle by the double-tap window so
                    // a second tap can still cancel it and become a seek.
                    handler.removeCallbacks(singleTapToggleTask);
                    handler.postDelayed(singleTapToggleTask, DOUBLE_TAP_WINDOW_MS);
                }
                gestureMode = 0;
                return true;
            }
            return false;
        });
    }

    // Item 6: left half rewinds 10s, right half fast-forwards 10s.
    private void doubleTapSeek(boolean rewind) {
        if (exoPlayer == null) return;
        long dur = exoPlayer.getDuration();
        long pos = exoPlayer.getCurrentPosition();
        long target = rewind ? Math.max(0L, pos - DOUBLE_TAP_SEEK_MS)
                : (dur > 0L ? Math.min(dur, pos + DOUBLE_TAP_SEEK_MS) : pos + DOUBLE_TAP_SEEK_MS);
        exoPlayer.seekTo(target);
        showHud(rewind ? "-10s" : "+10s");
    }

    public void prepareForNewEpisode(String nextTitle) {
        handler.removeCallbacks(progressTicker);
        handler.removeCallbacks(singleTapToggleTask);
        handler.removeCallbacks(hideHudTask);
        releasePlayer();
        if (nextTitle != null && !nextTitle.trim().isEmpty()) {
            titleView.setText(nextTitle.trim());
        }
        posText.setText("--:--");
        durText.setText("--:--");
        seekBar.setProgress(0);
        int target = (viewMode == VIEW_FULLSCREEN) ? VIEW_FULLSCREEN : VIEW_PORTRAIT;
        applyViewMode(target);
        loadingSpinner.setVisibility(View.VISIBLE);
    }

    // Item 1: plain-URI entry point (local vault / file / http). Same player,
    // no auth headers — delegates to playMediaWithHeaders with null headers.
    public void playMedia(String url, String title, long startPosMs) {
        playMediaWithHeaders(url, null, title, startPosMs);
    }

    @OptIn(markerClass = UnstableApi.class)
    public void playMediaWithHeaders(String url, Map<String, String> headers, String title, long startPosMs) {
        prepareForNewEpisode(title);
        DefaultLoadControl loadControl = new DefaultLoadControl.Builder()
                .setBufferDurationsMs(15000, 30000, 1000, 2000)
                .build();

        ExoPlayer.Builder builder = new ExoPlayer.Builder(activity).setLoadControl(loadControl);
        if (headers != null && !headers.isEmpty()) {
            DefaultHttpDataSource.Factory dsFactory = new DefaultHttpDataSource.Factory()
                    .setDefaultRequestProperties(headers)
                    .setAllowCrossProtocolRedirects(true);
            builder.setMediaSourceFactory(new DefaultMediaSourceFactory(dsFactory));
        }

        exoPlayer = builder.build();
        playerView.setPlayer(exoPlayer);
        exoPlayer.addListener(new Player.Listener() {
            @Override
            public void onPlaybackStateChanged(int state) {
                loadingSpinner.setVisibility(state == Player.STATE_BUFFERING ? View.VISIBLE : View.GONE);
            }
        });
        exoPlayer.setMediaItem(MediaItem.fromUri(Uri.parse(url)));
        if (startPosMs > 0L) exoPlayer.seekTo(startPosMs);
        exoPlayer.setPlaybackParameters(new PlaybackParameters(currentSpeed));
        exoPlayer.prepare();
        exoPlayer.setPlayWhenReady(true);
        setControlsVisible(true);
        scheduleAutoHide();
        handler.post(progressTicker);
    }

    public void onConfigurationChanged(Configuration newConfig) {
        gestureBlockUntilMs = System.currentTimeMillis() + 750L;
        if (viewMode == VIEW_HIDDEN) return;
        boolean land = newConfig.orientation == Configuration.ORIENTATION_LANDSCAPE;
        applyViewMode(land ? VIEW_FULLSCREEN : VIEW_PORTRAIT);
    }

    public boolean isShowing() {
        return viewMode != VIEW_HIDDEN;
    }

    public void closePlayer() {
        handler.removeCallbacks(progressTicker);
        handler.removeCallbacks(autoHideTask);
        handler.removeCallbacks(singleTapToggleTask);
        handler.removeCallbacks(hideHudTask);
        releasePlayer();
        viewMode = VIEW_HIDDEN;
        rootView.setVisibility(View.GONE);
        activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        if (listener != null) listener.onClosed();
    }

    private void applyViewMode(int target) {
        viewMode = target;
        gestureBlockUntilMs = System.currentTimeMillis() + 750L;
        rootView.setVisibility(View.VISIBLE);
        ViewGroup.LayoutParams lp = rootView.getLayoutParams();
        if (target == VIEW_FULLSCREEN) {
            lp.width = ViewGroup.LayoutParams.MATCH_PARENT;
            lp.height = ViewGroup.LayoutParams.MATCH_PARENT;
        } else {
            lp.width = ViewGroup.LayoutParams.MATCH_PARENT;
            lp.height = (int) (activity.getResources().getDisplayMetrics().widthPixels * 9f / 16f);
        }
        rootView.setLayoutParams(lp);
    }

    private void setControlsVisible(boolean visible) {
        controlsVisible = visible;
        int v = visible ? View.VISIBLE : View.GONE;
        topOverlay.setVisibility(v);
        bottomOverlay.setVisibility(v);
    }

    private void scheduleAutoHide() {
        handler.removeCallbacks(autoHideTask);
        handler.postDelayed(autoHideTask, 3500L);
    }

    private void showHud(String msg) {
        gestureHud.setText(msg);
        gestureHud.setVisibility(View.VISIBLE);
    }

    private void releasePlayer() {
        if (exoPlayer != null) {
            try { exoPlayer.stop(); } catch (Exception ignored) {}
            try { exoPlayer.release(); } catch (Exception ignored) {}
            exoPlayer = null;
        }
        playerView.setPlayer(null);
    }

    private float dp(float v) {
        return v * activity.getResources().getDisplayMetrics().density;
    }

    private static String formatTime(long ms) {
        long totalSec = Math.max(0L, ms / 1000L);
        long h = totalSec / 3600L;
        long m = (totalSec % 3600L) / 60L;
        long s = totalSec % 60L;
        if (h > 0) return String.format(Locale.US, "%d:%02d:%02d", h, m, s);
        return String.format(Locale.US, "%02d:%02d", m, s);
    }
}
