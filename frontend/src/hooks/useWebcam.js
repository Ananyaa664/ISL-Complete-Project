import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Manages real browser webcam access via MediaDevices API.
 * Does NOT perform any fake AI processing or frame simulation.
 */
export function useWebcam() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const [status, setStatus] = useState("idle"); // "idle" | "loading" | "active" | "error"
  const [error, setError] = useState(null);
  const [isMirrored, setIsMirrored] = useState(true);

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stop = useCallback(() => {
    stopTracks();
    setStatus("idle");
    setError(null);
  }, [stopTracks]);

  const start = useCallback(async () => {
    if (!navigator?.mediaDevices?.getUserMedia) {
      setStatus("error");
      setError(
        "Webcam access is not supported in this browser or requires a secure context (localhost / HTTPS)."
      );
      return;
    }

    stopTracks();
    setStatus("loading");
    setError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user",
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setStatus("active");
    } catch (err) {
      stopTracks();
      setStatus("error");
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setError(
          "Camera permission was denied. Allow camera access in your browser settings and try again."
        );
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        setError(
          "No webcam device was detected on this system. Connect a camera and retry."
        );
      } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        setError(
          "The webcam is currently in use by another application. Close it and retry."
        );
      } else {
        setError(err.message || "Unable to access the webcam.");
      }
    }
  }, [stopTracks]);

  /**
   * Capture the current live video frame as a JPEG Blob (unmirrored raw camera
   * frame so physical handedness matches the MediaPipe / training orientation).
   * Returns null if the video element is not ready yet.
   */
  const captureFrameBlob = useCallback(
    ({ maxWidth = 640, quality = 0.82 } = {}) => {
      const video = videoRef.current;
      if (
        !video ||
        video.readyState < 2 ||
        video.videoWidth === 0 ||
        video.videoHeight === 0
      ) {
        return Promise.resolve(null);
      }

      if (!canvasRef.current) {
        canvasRef.current = document.createElement("canvas");
      }
      const canvas = canvasRef.current;
      const scale =
        video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
      const width = Math.max(32, Math.round(video.videoWidth * scale));
      const height = Math.max(32, Math.round(video.videoHeight * scale));

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return Promise.resolve(null);
      }
      ctx.drawImage(video, 0, 0, width, height);

      return new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
      });
    },
    []
  );

  useEffect(() => {
    if (status === "active" && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [status]);

  useEffect(() => {
    return () => stopTracks();
  }, [stopTracks]);

  return {
    videoRef,
    status,
    error,
    isMirrored,
    toggleMirror: () => setIsMirrored((prev) => !prev),
    captureFrameBlob,
    start,
    stop,
  };
}
