"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

type CropRect = { x: number; y: number; w: number; h: number } | null;

function clamp(min: number, value: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function toCanvasFilters(opts: {
  brightness: number; // percent
  contrast: number; // percent
  saturation: number; // percent
  blur: number; // px
  grayscale: number; // percent
  sepia: number; // percent
}): string {
  return [
    `brightness(${opts.brightness}%)`,
    `contrast(${opts.contrast}%)`,
    `saturate(${opts.saturation}%)`,
    `blur(${opts.blur}px)`,
    `grayscale(${opts.grayscale}%)`,
    `sepia(${opts.sepia}%)`
  ].join(" ");
}

export default function ImageEditor() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  const [scale, setScale] = useState(1);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);

  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [blur, setBlur] = useState(0);
  const [grayscale, setGrayscale] = useState(0);
  const [sepia, setSepia] = useState(0);

  const [cropMode, setCropMode] = useState(false);
  const [cropRect, setCropRect] = useState<CropRect>(null);
  const [isDraggingCrop, setIsDraggingCrop] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const [exportQuality, setExportQuality] = useState(0.92);

  const filters = useMemo(
    () => toCanvasFilters({ brightness, contrast, saturation, blur, grayscale, sepia }),
    [brightness, contrast, saturation, blur, grayscale, sepia]
  );

  const resetAdjustments = useCallback(() => {
    setScale(1);
    setRotationDeg(0);
    setFlipH(false);
    setFlipV(false);
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setBlur(0);
    setGrayscale(0);
    setSepia(0);
    setCropRect(null);
  }, []);

  const loadFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        imageRef.current = img;
        setImageLoaded(true);
        resetAdjustments();
        requestAnimationFrame(draw);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  }, [resetAdjustments]);

  const onFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
  }, [loadFile]);

  const onDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadFile(file);
  }, [loadFile]);

  const onDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(true);
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
  }, []);

  function computeRotatedBounds(width: number, height: number, angleRad: number) {
    const cos = Math.abs(Math.cos(angleRad));
    const sin = Math.abs(Math.sin(angleRad));
    const w = width * cos + height * sin;
    const h = width * sin + height * cos;
    return { w, h };
  }

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img) return;

    const angleRad = (rotationDeg * Math.PI) / 180;
    const scaledW = img.width * scale;
    const scaledH = img.height * scale;
    const rotated = computeRotatedBounds(scaledW, scaledH, angleRad);

    canvas.width = Math.max(1, Math.round(rotated.w));
    canvas.height = Math.max(1, Math.round(rotated.h));

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.filter = filters;

    // Move origin to center
    ctx.translate(canvas.width / 2, canvas.height / 2);
    // Apply rotation
    ctx.rotate(angleRad);
    // Apply flips
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);

    // Draw image centered
    ctx.drawImage(img, -scaledW / 2, -scaledH / 2, scaledW, scaledH);

    ctx.restore();

    // Draw crop overlay
    if (cropMode && cropRect) {
      const overlay = canvas.getContext('2d');
      if (!overlay) return;
      overlay.save();
      overlay.fillStyle = 'rgba(0,0,0,0.35)';
      overlay.fillRect(0, 0, canvas.width, canvas.height);
      overlay.clearRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
      overlay.strokeStyle = '#0ea5e9';
      overlay.lineWidth = 2;
      overlay.strokeRect(cropRect.x + 1, cropRect.y + 1, cropRect.w - 2, cropRect.h - 2);
      overlay.restore();
    }
  }, [filters, flipH, flipV, rotationDeg, scale, cropMode, cropRect]);

  useEffect(() => { draw(); }, [draw]);

  const onCanvasPointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!cropMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = clamp(0, e.clientX - rect.left, rect.width);
    const y = clamp(0, e.clientY - rect.top, rect.height);
    dragStartRef.current = { x, y };
    setIsDraggingCrop(true);
    setCropRect({ x, y, w: 0, h: 0 });
  }, [cropMode]);

  const onCanvasPointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!cropMode || !isDraggingCrop || !dragStartRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = clamp(0, e.clientX - rect.left, rect.width);
    const y = clamp(0, e.clientY - rect.top, rect.height);
    const start = dragStartRef.current;
    const nx = Math.min(start.x, x);
    const ny = Math.min(start.y, y);
    const nw = Math.abs(x - start.x);
    const nh = Math.abs(y - start.y);
    setCropRect({ x: nx, y: ny, w: nw, h: nh });
  }, [cropMode, isDraggingCrop]);

  const onCanvasPointerUp = useCallback(() => {
    if (!cropMode) return;
    setIsDraggingCrop(false);
    dragStartRef.current = null;
  }, [cropMode]);

  const applyCrop = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !cropRect) return;

    const sx = Math.max(0, Math.floor(cropRect.x));
    const sy = Math.max(0, Math.floor(cropRect.y));
    const sw = Math.max(1, Math.min(canvas.width - sx, Math.floor(cropRect.w)));
    const sh = Math.max(1, Math.min(canvas.height - sy, Math.floor(cropRect.h)));

    const out = document.createElement('canvas');
    out.width = sw; out.height = sh;
    const octx = out.getContext('2d');
    if (!octx) return;
    octx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);

    const img = new Image();
    img.onload = () => {
      imageRef.current = img;
      // After cropping, reset adjustments for a fresh state
      setCropRect(null);
      setCropMode(false);
      setScale(1);
      setRotationDeg(0);
      setFlipH(false);
      setFlipV(false);
      requestAnimationFrame(draw);
    };
    img.src = out.toDataURL('image/png');
  }, [cropRect, draw]);

  const download = useCallback((type: 'image/png' | 'image/jpeg') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = type === 'image/png' ? 'edited.png' : 'edited.jpg';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }, type, type === 'image/jpeg' ? exportQuality : undefined);
  }, [exportQuality]);

  const rotateBy = useCallback((delta: number) => setRotationDeg((r) => r + delta), []);

  const quickActions = (
    <div className="row">
      <label className="file-input-label">
        <input className="file-input" type="file" accept="image/*" onChange={onFileChange} />
        <span>Upload</span>
      </label>
      <button onClick={() => rotateBy(-90)} disabled={!imageLoaded}>Rotate -90°</button>
      <button onClick={() => rotateBy(90)} disabled={!imageLoaded}>Rotate +90°</button>
      <button onClick={() => setFlipH((v) => !v)} disabled={!imageLoaded}>Flip H</button>
      <button onClick={() => setFlipV((v) => !v)} disabled={!imageLoaded}>Flip V</button>
      <button className="warn" onClick={resetAdjustments} disabled={!imageLoaded}>Reset</button>
    </div>
  );

  return (
    <section className="editor">
      <aside className="card controls">
        <h2>Controls</h2>
        <div className="group">
          {quickActions}
        </div>

        <div className="group">
          <label>
            <span>Zoom</span>
            <span>{scale.toFixed(2)}x</span>
          </label>
          <input type="range" min={0.1} max={3} step={0.01} value={scale} onChange={(e) => setScale(parseFloat(e.target.value))} disabled={!imageLoaded} />
        </div>

        <div className="group">
          <label>
            <span>Rotation</span>
            <span>{rotationDeg}°</span>
          </label>
          <input type="range" min={-180} max={180} step={1} value={rotationDeg} onChange={(e) => setRotationDeg(parseInt(e.target.value))} disabled={!imageLoaded} />
        </div>

        <div className="group">
          <label className="toggle">
            <input type="checkbox" checked={cropMode} onChange={(e) => { setCropMode(e.target.checked); setCropRect(null); }} disabled={!imageLoaded} />
            <span>Crop mode</span>
          </label>
          <div className="row">
            <button onClick={applyCrop} disabled={!imageLoaded || !cropMode || !cropRect}>Apply Crop</button>
          </div>
        </div>

        <h2>Adjustments</h2>
        <div className="group">
          <label><span>Brightness</span><span>{brightness}%</span></label>
          <input type="range" min={0} max={300} step={1} value={brightness} onChange={(e) => setBrightness(parseInt(e.target.value))} disabled={!imageLoaded} />
        </div>
        <div className="group">
          <label><span>Contrast</span><span>{contrast}%</span></label>
          <input type="range" min={0} max={300} step={1} value={contrast} onChange={(e) => setContrast(parseInt(e.target.value))} disabled={!imageLoaded} />
        </div>
        <div className="group">
          <label><span>Saturation</span><span>{saturation}%</span></label>
          <input type="range" min={0} max={300} step={1} value={saturation} onChange={(e) => setSaturation(parseInt(e.target.value))} disabled={!imageLoaded} />
        </div>
        <div className="group">
          <label><span>Blur</span><span>{blur}px</span></label>
          <input type="range" min={0} max={20} step={0.5} value={blur} onChange={(e) => setBlur(parseFloat(e.target.value))} disabled={!imageLoaded} />
        </div>
        <div className="group">
          <label><span>Grayscale</span><span>{grayscale}%</span></label>
          <input type="range" min={0} max={100} step={1} value={grayscale} onChange={(e) => setGrayscale(parseInt(e.target.value))} disabled={!imageLoaded} />
        </div>
        <div className="group">
          <label><span>Sepia</span><span>{sepia}%</span></label>
          <input type="range" min={0} max={100} step={1} value={sepia} onChange={(e) => setSepia(parseInt(e.target.value))} disabled={!imageLoaded} />
        </div>

        <h2>Export</h2>
        <div className="group">
          <label><span>JPEG Quality</span><span>{Math.round(exportQuality * 100)}%</span></label>
          <input type="range" min={0.1} max={1} step={0.01} value={exportQuality} onChange={(e) => setExportQuality(parseFloat(e.target.value))} />
          <div className="row">
            <button className="primary" onClick={() => download('image/png')} disabled={!imageLoaded}>Download PNG</button>
            <button className="primary" onClick={() => download('image/jpeg')} disabled={!imageLoaded}>Download JPEG</button>
          </div>
        </div>

        <div className="group" style={{fontSize: 12, color: '#64748b'}}>
          Tips: Drag-and-drop an image. Use <kbd>Crop mode</kbd> to select area. Rotate by 90° quickly with buttons.
        </div>
      </aside>

      <div className="card canvas-wrap">
        {!imageLoaded ? (
          <div className={"dropzone" + (dragOver ? " drag" : "")} onDrop={onDrop} onDragOver={onDragOver} onDragLeave={onDragLeave}>
            <p>Drop an image here or click Upload to choose a file.</p>
          </div>
        ) : (
          <div className="canvas-stage">
            <canvas
              ref={canvasRef}
              className="canvas"
              onPointerDown={onCanvasPointerDown}
              onPointerMove={onCanvasPointerMove}
              onPointerUp={onCanvasPointerUp}
            />
          </div>
        )}
      </div>
    </section>
  );
}
