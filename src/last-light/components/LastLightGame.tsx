import { useEffect, useRef } from 'react';
import '../styles/last-light.css';

interface LastLightGameProps {
  onBackToMenu: () => void;
}

export default function LastLightGame({ onBackToMenu }: LastLightGameProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const focusFrame = () => {
      iframeRef.current?.focus();
    };
    const t = window.setTimeout(focusFrame, 300);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="ll-root">
      <iframe
        ref={iframeRef}
        src="./last-light-godot/index.html"
        title="Harbor Beacon 3D"
        className="ll-godot-frame"
        allow="autoplay; fullscreen; gamepad"
        onLoad={() => iframeRef.current?.focus()}
      />

      <button className="ll-back-pill" onClick={onBackToMenu}>
        ← 3D City
      </button>
    </div>
  );
}
