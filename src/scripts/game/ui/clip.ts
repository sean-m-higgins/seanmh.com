// The replay as a video file, recorded straight off the canvas with the
// game's own sound. MP4 where the browser can write it, because that is what
// phones and chat apps play; WebM otherwise.

const FORMATS = [
  { mime: "video/mp4;codecs=avc1.640033,mp4a.40.2", ext: "mp4" },
  { mime: "video/mp4;codecs=avc1.640033,opus", ext: "mp4" },
  { mime: "video/mp4", ext: "mp4" },
  { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
  { mime: "video/webm", ext: "webm" },
];
const FPS = 60;
const BITS_PER_SECOND = 8_000_000; // small enough to send, sharp enough for moving snow

function bestFormat() {
  if (typeof MediaRecorder === "undefined" || !("captureStream" in HTMLCanvasElement.prototype)) return null;
  return FORMATS.find((f) => MediaRecorder.isTypeSupported(f.mime)) ?? null;
}

export const canRecord = (): boolean => bestFormat() !== null;

export interface Clip {
  /** Resolves with the video, or null if the browser gave up on it. */
  stop(): Promise<File | null>;
}

/** Starts recording the canvas (plus game audio). Null when unsupported. */
export function startClip(canvas: HTMLCanvasElement, audio: MediaStream | null): Clip | null {
  const format = bestFormat();
  if (!format) return null;

  const video = canvas.captureStream(FPS);
  const stream = new MediaStream([...video.getVideoTracks(), ...(audio?.getAudioTracks() ?? [])]);
  const chunks: Blob[] = [];
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType: format.mime, videoBitsPerSecond: BITS_PER_SECOND });
    recorder.start();
  } catch {
    video.getTracks().forEach((t) => t.stop());
    return null;
  }

  const finished = new Promise<File | null>((resolve) => {
    let failed = false;
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onerror = () => (failed = true); // a stop event always follows
    recorder.onstop = () => {
      video.getTracks().forEach((t) => t.stop()); // the audio track belongs to the game
      const type = format.mime.split(";")[0]!;
      resolve(failed || !chunks.length ? null : new File(chunks, `halfpipe.${format.ext}`, { type }));
    };
  });

  return {
    stop() {
      if (recorder.state !== "inactive") recorder.stop();
      return finished;
    },
  };
}

/** Whether the system share sheet will take this video. */
export const canShare = (file: File): boolean => navigator.canShare?.({ files: [file] }) ?? false;

/** Opens the share sheet. False if it couldn't; backing out of it is not a failure. */
export async function share(file: File): Promise<boolean> {
  try {
    await navigator.share({ files: [file] });
    return true;
  } catch (error) {
    return error instanceof DOMException && error.name === "AbortError";
  }
}

export function download(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // Safari reads it after the click returns
}

/** "Backside 540 Indy" and mp4 make halfpipe-backside-540-indy.mp4. */
export function nameClip(file: File, trick: string): File {
  const slug = trick.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const ext = file.name.split(".").pop();
  return new File([file], `halfpipe-${slug}.${ext}`, { type: file.type });
}
