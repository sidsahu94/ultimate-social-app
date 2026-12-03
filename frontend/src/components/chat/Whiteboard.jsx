import React, { useEffect, useRef, useState } from 'react';
import socket from '../../services/socket';
import { FaEraser, FaTimes, FaTrash, FaDownload } from 'react-icons/fa';

export default function Whiteboard({ roomId, onClose }) {
  const canvasRef = useRef(null);
  const lastPosRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [color, setColor] = useState('#00F2FE');
  const [brushSize, setBrushSize] = useState(5);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    canvas.width = Math.floor(window.innerWidth * 0.8);
    canvas.height = Math.floor(window.innerHeight * 0.6);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const onDrawEvent = ({ x, y, nx, ny, prevNx, prevNy, color: remoteColor, size, type }) => {
      const px = typeof nx === 'number' ? nx * canvas.width : x;
      const py = typeof ny === 'number' ? ny * canvas.height : y;
      ctx.lineWidth = size || 5;
      ctx.strokeStyle = remoteColor || '#00F2FE';
      if (type === 'start') {
        ctx.beginPath();
        ctx.arc(px, py, (size || 5) / 2, 0, Math.PI * 2);
        ctx.fillStyle = remoteColor || '#00F2FE';
        ctx.fill();
      } else if (type === 'move') {
        const sx = typeof prevNx === 'number' ? prevNx * canvas.width : px;
        const sy = typeof prevNy === 'number' ? prevNy * canvas.height : py;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
    };

    const onClearEvent = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    socket.on('wb:draw', onDrawEvent);
    socket.on('wb:clear', onClearEvent);
    return () => {
      socket.off('wb:draw', onDrawEvent);
      socket.off('wb:clear', onClearEvent);
    };
  }, []);

  const getPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const point = e.touches?.[0] || e;
    const x = point.clientX - rect.left;
    const y = point.clientY - rect.top;
    return {
      x,
      y,
      nx: rect.width > 0 ? x / rect.width : 0,
      ny: rect.height > 0 ? y / rect.height : 0,
    };
  };

  const startDraw = (e) => {
    setIsDrawing(true);
    const { x, y, nx, ny } = getPos(e);
    lastPosRef.current = { x, y, nx, ny };
    const ctx = canvasRef.current.getContext('2d');
    ctx.beginPath();
    ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    socket.emit('wb:draw', { roomId, nx, ny, x, y, color, size: brushSize, type: 'start' });
  };

  const moveDraw = (e) => {
    if (!isDrawing) return;
    e.preventDefault?.();
    const { x, y, nx, ny } = getPos(e);
    const prev = lastPosRef.current || { x, y, nx, ny };
    const ctx = canvasRef.current.getContext('2d');
    ctx.lineWidth = brushSize;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    socket.emit('wb:draw', {
      roomId,
      nx,
      ny,
      prevNx: prev.nx,
      prevNy: prev.ny,
      x,
      y,
      color,
      size: brushSize,
      type: 'move',
    });
    lastPosRef.current = { x, y, nx, ny };
  };

  const endDraw = () => {
    setIsDrawing(false);
    lastPosRef.current = null;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    socket.emit('wb:clear', { roomId });
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `whiteboard-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 backdrop-blur-md">
      <div className="relative overflow-hidden rounded-[32px] border border-white/10 bg-[#070B14] shadow-[0_25px_80px_rgba(0,0,0,.8)]">
        <div className="absolute left-4 top-4 flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#0A111E]/90 p-3 backdrop-blur-xl z-10 shadow-lg">
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-8 cursor-pointer rounded bg-transparent border-0" />
          <button onClick={() => setColor('#070B14')} title="Eraser" className="rounded p-2 text-[#CBD5E1] hover:bg-white/10 transition">
            <FaEraser />
          </button>
          <input
            type="range"
            min="2"
            max="20"
            value={brushSize}
            onChange={(e) => setBrushSize(Number(e.target.value))}
            className="mb-4 mt-8 w-20 -rotate-90 accent-[#00F2FE]"
          />
          <button onClick={handleClear} title="Clear Board" className="rounded p-2 text-[#CBD5E1] hover:bg-white/10 transition">
            <FaTrash size={13} />
          </button>
          <button onClick={handleDownload} title="Save PNG" className="rounded p-2 text-[#00F2FE] hover:bg-white/10 transition">
            <FaDownload size={13} />
          </button>
          <button onClick={onClose} title="Close Whiteboard" className="rounded bg-[#052E24]/30 p-2 text-[#FF6B8A] hover:bg-[#052E24]/60 transition">
            <FaTimes />
          </button>
        </div>

        <canvas
          ref={canvasRef}
          onMouseDown={startDraw}
          onMouseMove={moveDraw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={moveDraw}
          onTouchEnd={endDraw}
          className="cursor-crosshair touch-none bg-[#04070D]"
        />
      </div>
    </div>
  );
}
