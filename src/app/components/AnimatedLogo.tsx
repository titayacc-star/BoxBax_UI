import React from "react";

export function AnimatedLogo() {
  return (
    <div className="flex justify-center items-center mb-8">
      <div className="relative overflow-visible">
        {/* SVG Logo - w-32 h-32 with overflow visible */}
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" className="w-32 h-32 overflow-visible">
          <defs>
            <linearGradient id="animGradTop" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FF8A00" />
              <stop offset="100%" stopColor="#FF5C00" />
            </linearGradient>
            <linearGradient id="animGradLeft" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FF5C00" />
              <stop offset="100%" stopColor="#DF4E00" />
            </linearGradient>
            <linearGradient id="animGradRight" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#DF4E00" />
              <stop offset="100%" stopColor="#9C3200" />
            </linearGradient>
            
            <linearGradient id="animGradTopBack" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00F0FF" />
              <stop offset="100%" stopColor="#00A3FF" />
            </linearGradient>
            <linearGradient id="animGradLeftBack" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#00A3FF" />
              <stop offset="100%" stopColor="#0072B5" />
            </linearGradient>
            <linearGradient id="animGradRightBack" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#0072B5" />
              <stop offset="100%" stopColor="#004D7C" />
            </linearGradient>
          </defs>

          {/* Embedded CSS animations for maximum reliability and performance */}
          <style>{`
            @keyframes wobbleBlue {
              0%, 100% { transform: translate(23px, -9px); }
              50% { transform: translate(27px, -9px); }
            }
            @keyframes wobbleOrange {
              0%, 100% { transform: translate(3px, 15px); }
              50% { transform: translate(7px, 15px); }
            }
            @keyframes speedLineLeft {
              0% { transform: translateX(8px); opacity: 0; }
              30% { opacity: 0.9; }
              70% { opacity: 0.9; }
              100% { transform: translateX(-18px); opacity: 0; }
            }
            @keyframes speedLineRight {
              0% { transform: translateX(-8px); opacity: 0; }
              30% { opacity: 0.9; }
              70% { opacity: 0.9; }
              100% { transform: translateX(18px); opacity: 0; }
            }
            .blue-box-group {
              animation: wobbleBlue 2.0s ease-in-out infinite;
              transform-box: fill-box;
              transform-origin: center;
            }
            .orange-box-group {
              animation: wobbleOrange 2.0s ease-in-out infinite;
              transform-box: fill-box;
              transform-origin: center;
            }
            .speed-line-left-1 {
              animation: speedLineLeft 1.2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
              transform-box: fill-box;
            }
            .speed-line-left-2 {
              animation: speedLineLeft 1.0s cubic-bezier(0.4, 0, 0.2, 1) infinite;
              animation-delay: 0.3s;
              transform-box: fill-box;
            }
            .speed-line-left-3 {
              animation: speedLineLeft 1.4s cubic-bezier(0.4, 0, 0.2, 1) infinite;
              animation-delay: 0.6s;
              transform-box: fill-box;
            }
            .speed-line-right-1 {
              animation: speedLineRight 1.1s cubic-bezier(0.4, 0, 0.2, 1) infinite;
              animation-delay: 0.1s;
              transform-box: fill-box;
            }
            .speed-line-right-2 {
              animation: speedLineRight 0.9s cubic-bezier(0.4, 0, 0.2, 1) infinite;
              animation-delay: 0.4s;
              transform-box: fill-box;
            }
            .speed-line-right-3 {
              animation: speedLineRight 1.3s cubic-bezier(0.4, 0, 0.2, 1) infinite;
              animation-delay: 0.7s;
              transform-box: fill-box;
            }
          `}</style>

          {/* Speed / Motion lines container */}
          <g>
            {/* Left Speed Line 1 (Upper Left) */}
            <line
              x1="5" y1="38" x2="18" y2="38"
              stroke="#FF8A00"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="speed-line-left-1"
            />
            {/* Left Speed Line 2 (Mid Left) */}
            <line
              x1="1" y1="55" x2="15" y2="55"
              stroke="#FF5C00"
              strokeWidth="3.5"
              strokeLinecap="round"
              className="speed-line-left-2"
            />
            {/* Left Speed Line 3 (Lower Left) */}
            <line
              x1="7" y1="72" x2="17" y2="72"
              stroke="#DF4E00"
              strokeWidth="2"
              strokeLinecap="round"
              className="speed-line-left-3"
            />

            {/* Right Speed Line 1 (Upper Right) */}
            <line
              x1="82" y1="28" x2="95" y2="28"
              stroke="#00F0FF"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="speed-line-right-1"
            />
            {/* Right Speed Line 2 (Mid Right) */}
            <line
              x1="85" y1="45" x2="99" y2="45"
              stroke="#00A3FF"
              strokeWidth="3.5"
              strokeLinecap="round"
              className="speed-line-right-2"
            />
            {/* Right Speed Line 3 (Lower Right) */}
            <line
              x1="80" y1="62" x2="92" y2="62"
              stroke="#0072B5"
              strokeWidth="2"
              strokeLinecap="round"
              className="speed-line-right-3"
            />
          </g>

          {/* Main Logo Container */}
          <g>
            {/* Background Box (Bax) - Blue/Teal Theme */}
            <g className="blue-box-group">
              {/* Top Face */}
              <polygon points="35,20 60,32 35,44 10,32" fill="url(#animGradTopBack)" opacity="0.85" />
              {/* Left Face */}
              <polygon points="10,32 35,44 35,74 10,62" fill="url(#animGradLeftBack)" opacity="0.85" />
              {/* Right Face */}
              <polygon points="35,44 60,32 60,62 35,74" fill="url(#animGradRightBack)" opacity="0.85" />
            </g>

            {/* Foreground Box (Box) - Orange/Coral Theme */}
            <g className="orange-box-group">
              {/* Top Face */}
              <polygon points="35,20 60,32 35,44 10,32" fill="url(#animGradTop)" />
              {/* Left Face */}
              <polygon points="10,32 35,44 35,74 10,62" fill="url(#animGradLeft)" />
              {/* Right Face */}
              <polygon points="35,44 60,32 60,62 35,74" fill="url(#animGradRight)" />
              
              {/* Dynamic Cutout/Arrow on Top Face representing motion/shipping */}
              <polyline points="25,32 35,37 45,32" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.95" />
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
