/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Pause, 
  Play, 
  RotateCcw, 
  ArrowLeft, 
  ArrowRight, 
  ArrowDown, 
  ArrowUp,
  Trophy,
  Gamepad2
} from 'lucide-react';

// --- Constants ---
const COLS = 10;
const ROWS = 20;
const INITIAL_DROP_TIME = 800;
const MIN_DROP_TIME = 100;
const SPEED_INCREMENT = 0.95;

const COLOR_POOL = [
  'bg-cyan-500 shadow-[0_0_10px_rgba(6,182,212,0.5)]',
  'bg-pink-500 shadow-[0_0_10px_rgba(236,72,153,0.5)]',
  'bg-yellow-500 shadow-[0_0_10px_rgba(234,179,8,0.5)]',
  'bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]',
  'bg-purple-500 shadow-[0_0_10px_rgba(168,85,247,0.5)]',
  'bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.5)]',
];

type PieceType = 'I' | 'J' | 'L' | 'O' | 'S' | 'T' | 'Z';

interface Piece {
  shape: number[][];
  type: PieceType;
}

const PIECES: Record<PieceType, Piece> = {
  I: { shape: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], type: 'I' },
  J: { shape: [[1,0,0],[1,1,1],[0,0,0]], type: 'J' },
  L: { shape: [[0,0,1],[1,1,1],[0,0,0]], type: 'L' },
  O: { shape: [[1,1],[1,1]], type: 'O' },
  S: { shape: [[0,1,1],[1,1,0],[0,0,0]], type: 'S' },
  T: { shape: [[0,1,0],[1,1,1],[0,0,0]], type: 'T' },
  Z: { shape: [[1,1,0],[0,1,1],[0,0,0]], type: 'Z' },
};

const getRandomPiece = () => {
  const keys = Object.keys(PIECES) as PieceType[];
  const type = keys[Math.floor(Math.random() * keys.length)];
  const shape = PIECES[type].shape.map(row => 
    row.map(cell => (cell ? Math.floor(Math.random() * COLOR_POOL.length) + 1 : 0))
  );
  return { shape, type };
};

const createEmptyGrid = () => Array.from({ length: ROWS }, () => Array(COLS).fill(0));

// --- Components ---

export default function App() {
  const [grid, setGrid] = useState<any[][]>(createEmptyGrid());
  const [activePiece, setActivePiece] = useState<{ pos: { x: number; y: number }; shape: number[][] } | null>(null);
  const [nextPiece, setNextPiece] = useState(getRandomPiece());
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [lines, setLines] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [paused, setPaused] = useState(false);
  const [dropTime, setDropTime] = useState<number | null>(null);
  const [isMatching, setIsMatching] = useState(false);

  // Collision detection
  const checkCollision = (shape: number[][], pos: { x: number; y: number }, currentGrid: any[][]) => {
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (shape[y][x] !== 0) {
          const newX = x + pos.x;
          const newY = y + pos.y;
          if (newX < 0 || newX >= COLS || newY >= ROWS || (newY >= 0 && currentGrid[newY][newX] !== 0)) {
            return true;
          }
        }
      }
    }
    return false;
  };

  // Spawn a new piece
  const spawnPiece = useCallback((currentGrid: any[][]) => {
    const piece = nextPiece;
    const pos = { x: Math.floor(COLS / 2) - Math.floor(piece.shape[0].length / 2), y: 0 };
    
    if (checkCollision(piece.shape, pos, currentGrid)) {
      setGameOver(true);
      setDropTime(null);
      return;
    }

    setActivePiece({ pos, shape: piece.shape });
    setNextPiece(getRandomPiece());
  }, [nextPiece]);

  // Start/Reset game
  const startGame = () => {
    const empty = createEmptyGrid();
    setGrid(empty);
    setScore(0);
    setLevel(1);
    setLines(0);
    setGameOver(false);
    setPaused(false);
    setDropTime(INITIAL_DROP_TIME);
    
    const first = getRandomPiece();
    setNextPiece(getRandomPiece());
    setActivePiece({ 
      pos: { x: Math.floor(COLS / 2) - Math.floor(first.shape[0].length / 2), y: 0 }, 
      shape: first.shape 
    });
  };

  // Move piece
  const movePiece = (dir: { x: number; y: number }) => {
    if (!activePiece || gameOver || paused || isMatching) return;
    const newPos = { x: activePiece.pos.x + dir.x, y: activePiece.pos.y + dir.y };
    if (!checkCollision(activePiece.shape, newPos, grid)) {
      setActivePiece({ ...activePiece, pos: newPos });
      return true;
    }
    return false;
  };

  // Rotate piece
  const rotatePiece = () => {
    if (!activePiece || gameOver || paused || isMatching) return;
    const rotated = activePiece.shape[0].map((_, index) =>
      activePiece.shape.map(col => col[index]).reverse()
    );
    let offset = 0;
    while (checkCollision(rotated, { x: activePiece.pos.x + offset, y: activePiece.pos.y }, grid)) {
      offset += offset >= 0 ? -1 : 1;
      if (Math.abs(offset) > 2) return;
    }
    setActivePiece({ ...activePiece, pos: { ...activePiece.pos, x: activePiece.pos.x + offset }, shape: rotated });
  };

  // Match-3 and Gravity Logic
  const processMatches = useCallback(async (tempGrid: any[][]) => {
    setIsMatching(true);
    let totalCleared = 0;
    let hasChanges = true;

    while (hasChanges) {
      hasChanges = false;
      const toClear = new Set<string>();

      // 1. Check Tetris Rows
      for (let y = 0; y < ROWS; y++) {
        if (tempGrid[y].every(cell => cell !== 0)) {
          for (let x = 0; x < COLS; x++) toClear.add(`${x},${y}`);
        }
      }

      // 2. Check Match-3 Clusters
      const visited = new Set<string>();
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (tempGrid[y][x] === 0 || visited.has(`${x},${y}`)) continue;
          
          const cluster: {x: number, y: number}[] = [];
          const stack = [{x, y}];
          const color = tempGrid[y][x];
          
          while (stack.length > 0) {
            const curr = stack.pop()!;
            const key = `${curr.x},${curr.y}`;
            if (visited.has(key)) continue;
            visited.add(key);
            cluster.push(curr);

            const neighbors = [
              {x: curr.x + 1, y: curr.y}, {x: curr.x - 1, y: curr.y},
              {x: curr.x, y: curr.y + 1}, {x: curr.x, y: curr.y - 1}
            ];
            for (const n of neighbors) {
              if (n.x >= 0 && n.x < COLS && n.y >= 0 && n.y < ROWS && tempGrid[n.y][n.x] === color) {
                stack.push(n);
              }
            }
          }

          if (cluster.length >= 3) {
            cluster.forEach(c => toClear.add(`${c.x},${c.y}`));
          }
        }
      }

      if (toClear.size > 0) {
        hasChanges = true;
        totalCleared += toClear.size;
        
        // Clear marked cells
        toClear.forEach(key => {
          const [x, y] = key.split(',').map(Number);
          tempGrid[y][x] = 0;
        });

        setGrid([...tempGrid.map(r => [...r])]);
        await new Promise(r => setTimeout(r, 200));

        // 3. Apply Gravity (Cascading)
        for (let x = 0; x < COLS; x++) {
          let writeIdx = ROWS - 1;
          for (let y = ROWS - 1; y >= 0; y--) {
            if (tempGrid[y][x] !== 0) {
              tempGrid[writeIdx][x] = tempGrid[y][x];
              if (writeIdx !== y) tempGrid[y][x] = 0;
              writeIdx--;
            }
          }
        }
        setGrid([...tempGrid.map(r => [...r])]);
        await new Promise(r => setTimeout(r, 200));
      }
    }

    if (totalCleared > 0) {
      setScore(prev => prev + totalCleared * 10 * level);
      setLines(prev => {
        const newLines = prev + Math.floor(totalCleared / 10);
        if (Math.floor(newLines / 10) > Math.floor(prev / 10)) {
          setLevel(l => l + 1);
          setDropTime(t => (t ? Math.max(MIN_DROP_TIME, t * SPEED_INCREMENT) : null));
        }
        return newLines;
      });
    }

    setIsMatching(false);
    spawnPiece(tempGrid);
  }, [level, spawnPiece]);

  const lockPiece = useCallback(() => {
    if (!activePiece) return;
    const newGrid = grid.map(row => [...row]);
    activePiece.shape.forEach((row, y) => {
      row.forEach((value, x) => {
        if (value !== 0) {
          const gridY = y + activePiece.pos.y;
          const gridX = x + activePiece.pos.x;
          if (gridY >= 0) newGrid[gridY][gridX] = value;
        }
      });
    });
    setGrid(newGrid);
    setActivePiece(null);
    processMatches(newGrid);
  }, [activePiece, grid, processMatches]);

  // Drop piece
  const drop = useCallback(() => {
    if (isMatching) return;
    if (!movePiece({ x: 0, y: 1 })) {
      lockPiece();
    }
  }, [movePiece, lockPiece, isMatching]);

  const hardDrop = () => {
    if (!activePiece || gameOver || paused || isMatching) return;
    let newY = activePiece.pos.y;
    while (!checkCollision(activePiece.shape, { x: activePiece.pos.x, y: newY + 1 }, grid)) {
      newY++;
    }
    setActivePiece({ ...activePiece, pos: { ...activePiece.pos, y: newY } });
  };

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (gameOver || isMatching) return;
      switch (e.key) {
        case 'ArrowLeft': movePiece({ x: -1, y: 0 }); break;
        case 'ArrowRight': movePiece({ x: 1, y: 0 }); break;
        case 'ArrowDown': movePiece({ x: 0, y: 1 }); break;
        case 'ArrowUp': rotatePiece(); break;
        case ' ': hardDrop(); break;
        case 'p': setPaused(prev => !prev); break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePiece, gameOver, paused, grid, isMatching]);

  // Game loop
  useEffect(() => {
    if (dropTime && !paused && !gameOver && !isMatching) {
      const id = setInterval(drop, dropTime);
      return () => clearInterval(id);
    }
  }, [drop, dropTime, paused, gameOver, isMatching]);

  // Render helpers
  const renderGrid = () => {
    const displayGrid = grid.map(row => [...row]);
    if (activePiece) {
      activePiece.shape.forEach((row, y) => {
        row.forEach((value, x) => {
          if (value !== 0) {
            const gridY = y + activePiece.pos.y;
            const gridX = x + activePiece.pos.x;
            if (gridY >= 0 && gridY < ROWS && gridX >= 0 && gridX < COLS) {
              displayGrid[gridY][gridX] = value;
            }
          }
        });
      });
    }

    return displayGrid.map((row, y) => (
      <div key={y} className="flex">
        {row.map((cell, x) => (
          <div 
            key={`${x}-${y}`} 
            className={`w-6 h-6 sm:w-8 sm:h-8 border-[0.5px] border-slate-800/50 flex items-center justify-center transition-all duration-200 ${cell ? COLOR_POOL[cell - 1] : 'bg-slate-900/40'}`}
          >
            {cell !== 0 && (
              <div className="w-full h-full border-t-2 border-l-2 border-white/20 rounded-sm" />
            )}
          </div>
        ))}
      </div>
    ));
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-slate-950 selection:bg-cyan-500/30">
      {/* Header */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8 text-center"
      >
        <h1 className="text-4xl sm:text-6xl font-bold tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-600 drop-shadow-sm">
          TETRIS MASTER
        </h1>
        <p className="text-slate-400 font-mono text-sm mt-2 uppercase tracking-widest">Retro Arcade Experience</p>
      </motion.div>

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Left Panel: Stats */}
        <div className="hidden lg:flex flex-col gap-4 w-48">
          <StatCard label="Score" value={score} icon={<Trophy className="w-4 h-4 text-yellow-400" />} />
          <StatCard label="Level" value={level} icon={<Gamepad2 className="w-4 h-4 text-cyan-400" />} />
          <StatCard label="Lines" value={lines} icon={<RotateCcw className="w-4 h-4 text-purple-400" />} />
        </div>

        {/* Main Game Board */}
        <div className="relative group">
          <div className="absolute -inset-1 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-lg blur opacity-25 group-hover:opacity-40 transition duration-1000"></div>
          <div className="relative bg-slate-900 border border-slate-800 p-1 rounded-lg shadow-2xl overflow-hidden">
            <div className="flex flex-col">
              {renderGrid()}
            </div>

            {/* Overlays */}
            <AnimatePresence>
              {(gameOver || paused || !dropTime) && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center"
                >
                  {gameOver ? (
                    <>
                      <h2 className="text-4xl font-bold text-red-500 mb-2">GAME OVER</h2>
                      <p className="text-slate-400 mb-6">Final Score: {score}</p>
                      <button 
                        onClick={startGame}
                        className="px-8 py-3 bg-white text-slate-950 font-bold rounded-full hover:bg-cyan-400 transition-colors flex items-center gap-2"
                      >
                        <RotateCcw className="w-5 h-5" /> TRY AGAIN
                      </button>
                    </>
                  ) : paused ? (
                    <>
                      <h2 className="text-4xl font-bold text-cyan-400 mb-6">PAUSED</h2>
                      <button 
                        onClick={() => setPaused(false)}
                        className="px-8 py-3 bg-white text-slate-950 font-bold rounded-full hover:bg-cyan-400 transition-colors flex items-center gap-2"
                      >
                        <Play className="w-5 h-5" /> RESUME
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="w-20 h-20 bg-cyan-500/20 rounded-full flex items-center justify-center mb-6 animate-pulse">
                        <Gamepad2 className="w-10 h-10 text-cyan-400" />
                      </div>
                      <h2 className="text-3xl font-bold text-white mb-6">READY?</h2>
                      <button 
                        onClick={startGame}
                        className="px-10 py-4 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-bold rounded-xl hover:scale-105 transition-transform shadow-lg shadow-cyan-500/25"
                      >
                        START GAME
                      </button>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Right Panel: Next Piece & Stats & Controls */}
        <div className="flex flex-col gap-4 w-full lg:w-64">
          {/* Next Piece & Stats Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-4">
            {/* Next Piece */}
            <div className="bg-slate-900/50 border border-slate-800 p-4 rounded-xl backdrop-blur-md">
              <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-3">Next Piece</p>
              <div className="flex items-center justify-center h-20">
                <div className="grid grid-cols-4 gap-1">
                  {nextPiece.shape.map((row, y) => 
                    row.map((cell, x) => (
                      <div 
                        key={`${x}-${y}`} 
                        className={`w-3 h-3 rounded-sm ${cell ? COLOR_POOL[cell - 1] : 'bg-transparent'}`}
                      />
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Stats for Mobile/Small Screen (Hidden on Large) */}
            <div className="lg:hidden grid grid-cols-1 gap-2">
              <StatCard label="Score" value={score} compact />
              <StatCard label="Level" value={level} compact />
            </div>
          </div>

          {/* Game Controls - Always Visible */}
          <div className="bg-slate-900/40 border border-slate-800/60 p-6 rounded-2xl backdrop-blur-xl shadow-inner">
            <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-6 text-center">Touch Controls</p>
            
            <div className="grid grid-cols-3 gap-3 max-w-[240px] mx-auto">
              {/* Row 1 */}
              <div />
              <ControlButton 
                icon={<ArrowUp className="w-6 h-6" />} 
                onClick={rotatePiece} 
                color="bg-purple-500/20 border-purple-500/40 text-purple-400"
                label="ROTATE"
              />
              <div />

              {/* Row 2 */}
              <ControlButton 
                icon={<ArrowLeft className="w-6 h-6" />} 
                onClick={() => movePiece({ x: -1, y: 0 })} 
                color="bg-blue-500/20 border-blue-500/40 text-blue-400"
              />
              <ControlButton 
                icon={<ArrowDown className="w-6 h-6" />} 
                onClick={() => movePiece({ x: 0, y: 1 })} 
                color="bg-cyan-500/20 border-cyan-500/40 text-cyan-400"
              />
              <ControlButton 
                icon={<ArrowRight className="w-6 h-6" />} 
                onClick={() => movePiece({ x: 1, y: 0 })} 
                color="bg-blue-500/20 border-blue-500/40 text-blue-400"
              />

              {/* Row 3 */}
              <ControlButton 
                icon={<Pause className="w-5 h-5" />} 
                onClick={() => setPaused(!paused)} 
                color="bg-slate-700/30 border-slate-600/40 text-slate-400"
                label={paused ? "PLAY" : "PAUSE"}
              />
              <ControlButton 
                icon={<ArrowDown className="w-6 h-6 rotate-180" />} 
                onClick={hardDrop} 
                color="bg-red-500/20 border-red-500/40 text-red-400"
                label="DROP"
              />
              <ControlButton 
                icon={<RotateCcw className="w-5 h-5" />} 
                onClick={startGame} 
                color="bg-slate-700/30 border-slate-600/40 text-slate-400"
                label="RESET"
              />
            </div>
          </div>

          {/* Keyboard Legend (Desktop Only) */}
          <div className="hidden lg:block bg-slate-900/20 border border-slate-800/30 p-4 rounded-xl">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />
              <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Keyboard Shortcuts</p>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[10px] text-slate-500 font-mono">
              <div className="flex justify-between border-b border-slate-800/50 pb-1"><span>Arrows</span> <span className="text-slate-400">Move</span></div>
              <div className="flex justify-between border-b border-slate-800/50 pb-1"><span>Up</span> <span className="text-slate-400">Rotate</span></div>
              <div className="flex justify-between border-b border-slate-800/50 pb-1"><span>Space</span> <span className="text-slate-400">Drop</span></div>
              <div className="flex justify-between border-b border-slate-800/50 pb-1"><span>P</span> <span className="text-slate-400">Pause</span></div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="mt-12 text-slate-600 text-[10px] font-mono uppercase tracking-[0.3em] flex items-center gap-4">
        <span>Tetris Master v1.0</span>
        <span className="w-1 h-1 rounded-full bg-slate-800" />
        <span>Arcade Edition</span>
      </footer>
    </div>
  );
}

function StatCard({ label, value, icon, compact = false }: { label: string; value: number; icon?: React.ReactNode; compact?: boolean }) {
  return (
    <div className={`bg-slate-900/50 border border-slate-800 rounded-xl backdrop-blur-md ${compact ? 'p-3 flex flex-col items-center' : 'p-4'}`}>
      <div className={`flex items-center gap-2 mb-1 ${compact ? 'justify-center' : ''}`}>
        {icon}
        <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">{label}</p>
      </div>
      <p className={`${compact ? 'text-xl' : 'text-2xl'} font-bold font-mono text-white`}>{value.toLocaleString()}</p>
    </div>
  );
}

function ControlButton({ icon, onClick, label, color = "bg-slate-800/50 border-slate-700 text-slate-300" }: { icon: React.ReactNode; onClick: () => void; label?: string; color?: string }) {
  return (
    <button 
      onPointerDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      className={`flex flex-col items-center justify-center p-4 ${color} border rounded-2xl transition-all active:scale-90 active:brightness-125 shadow-lg hover:brightness-110 group`}
    >
      <div className="group-active:scale-110 transition-transform">
        {icon}
      </div>
      {label && <span className="text-[8px] mt-1.5 font-bold tracking-tighter opacity-80">{label}</span>}
    </button>
  );
}
