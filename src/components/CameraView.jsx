// "Show": the camera's two parts on the page. The camera itself is useCamera.js.
//   CameraPrompt: before the tap: what happens to the picture, and the clearly named button.
//   CameraWindow: the mirrored picture with the hand's points, what it reads, loading, and one hint.
// The picture never leaves the device.
import { TIPS } from '../input/useCamera.js';
import Icon from './Icon.jsx';

export function CameraPrompt({ onAllow, status }) {
  return (
    <div className="cam cam--off">
      {status === 'denied' && <p className="msg msg--error" role="alert">The camera is not allowed. You can allow it in the browser&apos;s settings, or play by tap.</p>}
      {status === 'failed' && <p className="msg msg--error" role="alert">The camera or the hand model could not start. Tap still works.</p>}
      {status === 'lost' && <p className="msg msg--error" role="alert">The camera stopped. Start it again, or play by tap.</p>}
      <p className="cam-line">The picture stays on this device. Only the 21 points of your hand are read, here in your browser.</p>
      <button type="button" className="btn btn--primary" data-main onClick={onAllow}>{status === 'denied' || status === 'failed' || status === 'lost' ? 'Try the camera again' : 'Play with my hand'}</button>
      <p className="cam-small">About 12 MB to download once. Tap always works too.</p>
    </div>
  );
}

const LOADING = { loading: 'Loading the hand model', starting: 'Starting the camera…', warming: 'Getting ready…' };

export function CameraWindow({ cam, label, sure, reading, onOff, children, tip = cam.tip }) {
  const busy = LOADING[cam.status];
  return (
    <div className={`cam-window ${reading ? 'is-reading' : ''}`}>
      <video ref={cam.videoRef} className="cam-video" playsInline muted aria-hidden="true" />
      <canvas ref={cam.canvasRef} className="cam-points" aria-hidden="true" />
      {cam.status === 'on' && label && <span className="cam-read" aria-hidden="true">{label}{sure != null && <small> {Math.round(sure * 100)}%</small>}</span>}
      {busy && (
        <div className="cam-load" role="status">
          <span>{busy}</span>
          {cam.status === 'loading' && <><progress max="1" value={cam.progress} aria-label="Loading the hand model" /><span className="mono">{Math.round(cam.progress * 100)}%</span></>}
        </div>
      )}
      {children}
      {cam.status === 'on' && tip && <p className="cam-tip" role="status">{TIPS[tip]}</p>}
      <button type="button" className="cam-off" onClick={onOff} aria-label="Camera off" title="Camera off"><Icon name="cross" /></button>
    </div>
  );
}
