import { useState, useRef, useLayoutEffect } from "react";
import { saveAs } from "file-saver";
import * as d3 from "d3";

const DOS_FONT = "Lucida Console, monospace";
const DEG_OPTIONS = [0, 15, 30, 45, 60, 90, 120, 180, 270, 360];
const PULSE_TYPES = ["sine", "square", "triangle", "sawtooth"];
const MODULATION_TYPES = ["AM", "FM", "QAM", "PCM", "PSK"];
const THRESHOLDS = ["half", "quarter", "zero"];
const LINE_TYPES = [
  { name: "Solid", value: "solid", dash: "" },
  { name: "Dashed", value: "dashed", dash: "8,4" },
  { name: "Dotted", value: "dotted", dash: "2,4" },
  { name: "Dash-dot", value: "dashdot", dash: "8,4,2,4" },
];

const LINE_EFFECTS = [
  { name: "Default", value: "default" },
  { name: "Shadow/Depth", value: "shadow" },
  { name: "Neon Glow", value: "neon" },
  { name: "Electric/Lightning", value: "electric" },
];

// Default configuration
const DEFAULT_CONFIG = {
  waves: [
    {
      text: "Hello",
      mode: "hex",
      sample: 1,
      phase: 0,
      colour: "#00aaff",
      freq: 1,
      amp: 1,
      modulation: "AM",
      carrierFreq: 10,
      threshold: "half",
      labelOffset: 0,
      lineWidth: 2,
      lineType: "solid",
      lineEffect: "default",
      period: 1,
    },
    {
      text: "World",
      mode: "hex",
      sample: 1,
      phase: Math.PI / 6,
      colour: "#ff4444",
      freq: 1,
      amp: 0.8,
      modulation: "FM",
      carrierFreq: 8,
      threshold: "half",
      labelOffset: -15,
      lineWidth: 2,
      lineType: "solid",
      lineEffect: "default",
      period: 1,
    },
    {
      text: "Test",
      mode: "bin",
      sample: 1,
      phase: Math.PI / 3,
      colour: "#44aaff",
      freq: 1,
      amp: 0.6,
      modulation: "QAM",
      carrierFreq: 12,
      threshold: "half",
      labelOffset: 15,
      lineWidth: 2,
      lineType: "dashed",
      lineEffect: "default",
      period: 1,
    },
  ],
  settings: {
    charsPerWave: 1,
    samplesPerChar: 100,
    bufferCycles: 2,
    autoFit: true,
    zoom: 1,
    pulseType: "sine",
    pulseAmp: 0.3,
    pulseCol: "#00aaff",
    pulseLineWidth: 1,
    pulseLineType: "dotted",
    pulseFreq: 1,
    showPulse: true,
    pulseGlow: 0,
    pulseGlowColor: "#00aaff",
    pulseParticles: 0,
    showVolt: true,
    scalePos: "bufferMid",
    scaleCol: "#ffffff",
    scaleLineWidth: 1.5,
    scaleLineType: "solid",
    scaleLabel: "Voltage (V)",
    scaleLabelCol: "#ffffff",
    scaleLabelSize: 12,
    scaleSteps: 8,
    gridV: true,
    gridH: true,
    gridStep: 50,
    showLabels: true,
    labelSize: 10,
    labelCol: "#00ff00",
    bg: "#111111",
    alpha: 0.95,
    darkMode: true,
  }
};

// helper functions
const chunk = (str, n) => str.match(new RegExp(`.{1,${n}}`, `g`)) || [];
const textToHex = txt =>
  [...txt].map(c => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
const textToBin = txt =>
  [...txt].map(c => c.charCodeAt(0).toString(2).padStart(8, "0")).join("");

// Converts any CSS color to a 6-digit hex string (without #)
function colorToHex6(color) {
  let ctx = document.createElement("canvas").getContext("2d");
  ctx.fillStyle = color;
  let computed = ctx.fillStyle;
  // If already in hex
  if (/^#[0-9a-f]{6}$/i.test(computed)) return computed.slice(1);
  // If 3-digit hex
  if (/^#[0-9a-f]{3}$/i.test(computed)) {
    return computed.slice(1).split("").map(x => x + x).join("");
  }
  // If rgb/rgba
  if (computed.startsWith("rgb")) {
    let rgb = computed.match(/\d+/g);
    if (rgb && rgb.length >= 3) {
      return rgb.slice(0, 3).map(x => (+x).toString(16).padStart(2, "0")).join("");
    }
  }
  // fallback to black
  return "000000";
}

// Modulation functions
const applyModulation = (baseSignal, amplitude, frequency, phase, modType, carrierFreq = 10) => {
  switch (modType) {
    case "AM": // Amplitude Modulation (standard: (1 + m * baseSignal) * carrier)
      const modulationIndex = 1; // You can make this configurable if desired
      return amplitude * (1 + modulationIndex * baseSignal) * Math.sin(2 * Math.PI * carrierFreq * phase);
    
    case "FM": // Frequency Modulation
      const freqDev = 5; // frequency deviation
      const instFreq = carrierFreq + freqDev * baseSignal;
      return amplitude * Math.sin(2 * Math.PI * instFreq * phase);
    
    case "QAM": // Quadrature Amplitude Modulation
      const I = baseSignal * Math.cos(2 * Math.PI * carrierFreq * phase);
      const Q = baseSignal * Math.sin(2 * Math.PI * carrierFreq * phase);
      return amplitude * (I + Q) / Math.sqrt(2);
    
    case "PSK": // Phase Shift Keying
      const phaseShift = baseSignal > 0.5 ? 0 : Math.PI;
      return amplitude * Math.sin(2 * Math.PI * carrierFreq * phase + phaseShift);
    
    case "PCM": // Pulse Code Modulation (digital representation)
      return amplitude * (baseSignal > 0.5 ? 1 : -1);
    
    default:
      return amplitude * baseSignal * Math.sin(2 * Math.PI * frequency * phase);
  }
};

const modernSection = {
  background: "#23272f",
  borderRadius: 12,
  boxShadow: "0 2px 12px #0002",
  padding: 20,
  marginBottom: 20,
  border: "none",
  transition: "box-shadow 0.2s",
};

const modernLabel = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  fontWeight: 500,
  fontSize: 14,
  marginBottom: 10,
  minWidth: 120,
};

const modernInput = {
  background: "#181b20",
  color: "#fff",
  border: "1px solid #333",
  borderRadius: 6,
  padding: "6px 10px",
  fontSize: 14,
  outline: "none",
  transition: "border 0.2s",
  minWidth: 80,
};

const modernSelect = {
  ...modernInput,
  padding: "6px 8px",
};

const modernSlider = {
  accentColor: "#0af",
  width: 100,
};

const modernButton = {
  background: "linear-gradient(90deg,#0af,#08f)",
  color: "#fff",
  border: "none",
  borderRadius: 8,
  padding: "10px 24px",
  fontWeight: 700,
  fontSize: 16,
  cursor: "pointer",
  margin: "8px 4px",
  boxShadow: "0 2px 8px #0003",
  transition: "background 0.2s,box-shadow 0.2s",
};

export default function App() {
  const [waves, setWaves] = useState(DEFAULT_CONFIG.waves);

  // Global settings
  const [charsPerWave, setChars] = useState(DEFAULT_CONFIG.settings.charsPerWave);
  const [samplesPerChar, setSamples] = useState(DEFAULT_CONFIG.settings.samplesPerChar);
  const [bufferCycles, setBuffer] = useState(DEFAULT_CONFIG.settings.bufferCycles);
  const [autoFit, setAutoFit] = useState(DEFAULT_CONFIG.settings.autoFit);
  const [zoom, setZoom] = useState(DEFAULT_CONFIG.settings.zoom);

  // Pulse/carrier settings
  const [pulseType, setPulseType] = useState(DEFAULT_CONFIG.settings.pulseType);
  const [pulseAmp, setPulseAmp] = useState(DEFAULT_CONFIG.settings.pulseAmp);
  const [pulseCol, setPulseCol] = useState(DEFAULT_CONFIG.settings.pulseCol);
  const [pulseLineWidth, setPulseLineWidth] = useState(DEFAULT_CONFIG.settings.pulseLineWidth);
  const [pulseLineType, setPulseLineType] = useState(DEFAULT_CONFIG.settings.pulseLineType);
  const [pulseFreq, setPulseFreq] = useState(DEFAULT_CONFIG.settings.pulseFreq);
  const [showPulse, setShowPulse] = useState(DEFAULT_CONFIG.settings.showPulse);
  const [pulseGlow, setPulseGlow] = useState(DEFAULT_CONFIG.settings.pulseGlow);
  const [pulseGlowColor, setPulseGlowColor] = useState(DEFAULT_CONFIG.settings.pulseGlowColor);
  const [pulseParticles, setPulseParticles] = useState(DEFAULT_CONFIG.settings.pulseParticles);

  // Voltage scale
  const [showVolt, setShowVolt] = useState(DEFAULT_CONFIG.settings.showVolt);
  const [scalePos, setScalePos] = useState(DEFAULT_CONFIG.settings.scalePos);
  const [scaleXOffset, setScaleXOffset] = useState(DEFAULT_CONFIG.settings.scaleXOffset || 0);
  const [scaleCol, setScaleCol] = useState(DEFAULT_CONFIG.settings.scaleCol);
  const [scaleLineWidth, setScaleLineWidth] = useState(DEFAULT_CONFIG.settings.scaleLineWidth);
  const [scaleLineType, setScaleLineType] = useState(DEFAULT_CONFIG.settings.scaleLineType);
  const [scaleLabel, setScaleLabel] = useState(DEFAULT_CONFIG.settings.scaleLabel);
  const [scaleLabelCol, setScaleLabelCol] = useState(DEFAULT_CONFIG.settings.scaleLabelCol);
  const [scaleLabelSize, setScaleLabelSize] = useState(DEFAULT_CONFIG.settings.scaleLabelSize);
  const [scaleSteps, setScaleSteps] = useState(DEFAULT_CONFIG.settings.scaleSteps);
  
  // Display settings
  const [gridV, setGridV] = useState(DEFAULT_CONFIG.settings.gridV);
  const [gridH, setGridH] = useState(DEFAULT_CONFIG.settings.gridH);
  const [gridStep, setGridStep] = useState(DEFAULT_CONFIG.settings.gridStep);
  const [showLabels, setShowLabels] = useState(DEFAULT_CONFIG.settings.showLabels);
  const [labelSize, setLabelSize] = useState(DEFAULT_CONFIG.settings.labelSize);
  const [labelCol, setLabelCol] = useState(DEFAULT_CONFIG.settings.labelCol);
  const [bg, setBg] = useState(DEFAULT_CONFIG.settings.bg);
  const [alpha, setAlpha] = useState(DEFAULT_CONFIG.settings.alpha);

  // Theme settings
  const [darkMode, setDarkMode] = useState(DEFAULT_CONFIG.settings.darkMode);

  // responsive width
  const container = useRef(null);
  const [width, setWidth] = useState(1200);
  const [animationTime, setAnimationTime] = useState(0);
  const height = 600;
  
  useLayoutEffect(() => {
    const updateWidth = () => {
      const containerWidth = container.current?.offsetWidth || 1200;
      setWidth(Math.max(800, containerWidth - 40));
    };
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, [container]);

  // Animation loop for particle effects
  useLayoutEffect(() => {
    let animationId;
    const animate = () => {
      setAnimationTime(Date.now() / 1000);
      animationId = requestAnimationFrame(animate);
    };
    if (showPulse && pulseParticles > 0) {
      animationId = requestAnimationFrame(animate);
    }
    return () => {
      if (animationId) {
        cancelAnimationFrame(animationId);
      }
    };
  }, [showPulse, pulseParticles]);

  // Calculate buffer zones and data
  const bufferSamples = bufferCycles * samplesPerChar;
  const margin = { l: 80, r: 60, t: 50, b: 80 };

  // Generate waveform data with proper modulation and buffer zones
  const wavePts = waves.map(w => {
    const rawStr = w.mode === "bin" ? textToBin(w.text) : textToHex(w.text);
    const segments = chunk(rawStr, charsPerWave);
    const pts = [];
    
    // Add starting buffer zone at 0V
    for (let i = 0; i < bufferSamples; i++) {
      pts.push({ x: i, y: 0, label: "", segIdx: -1 });
    }
    
    segments.forEach((seg, segIdx) => {
      // Calculate amplitude based on data
      let dataAmp;
      if (w.mode === "bin") {
        const bit = seg[0] || '0';
        dataAmp = bit === "1" ? 1 : (w.threshold === "quarter" ? 0.25 : w.threshold === "zero" ? 0 : 0.5);
      } else {
        dataAmp = parseInt(seg, 16) / (Math.pow(16, seg.length) - 1) || 0;
      }
      
      // Generate samples for this segment with period adjustment
      const segmentSamples = Math.floor(samplesPerChar * (w.period || 1));
      for (let i = 0; i < segmentSamples; i++) {
        const x = bufferSamples + segIdx * segmentSamples + i;
        const normalizedTime = i / segmentSamples;
        const phaseTime = (normalizedTime * w.freq) + (w.phase / (2 * Math.PI));
        
        // Apply modulation
        const y = applyModulation(
          dataAmp,
          w.amp,
          w.freq,
          phaseTime,
          w.modulation,
          w.carrierFreq
        );
        
        pts.push({ x, y, label: seg.toUpperCase(), segIdx });
      }
    });
    
    // Add ending buffer zone at 0V
    for (let i = 0; i < bufferSamples; i++) {
      const x = bufferSamples + segments.length * Math.floor(samplesPerChar * (w.period || 1)) + i;
      pts.push({ x, y: 0, label: "", segIdx: -1 });
    }
    
    return pts;
  });

  // Calculate display bounds
  const allXValues = wavePts.flat().map(p => p.x);
  const maxDataX = allXValues.length > 0 ? Math.max(...allXValues, bufferSamples) : bufferSamples;
  const totalSamples = maxDataX + bufferSamples;
  
  // Fixed auto-fit zoom calculation
  const displayWidth = width - margin.l - margin.r;
  const autoZoom = totalSamples > 0 && displayWidth > 0 ? displayWidth / totalSamples : 1;
  const effectiveZoom = autoFit ? autoZoom : zoom;

  // Scales - corrected domain calculation for auto-fit
  const xScale = d3.scaleLinear()
    .domain(autoFit ? [0, totalSamples] : [0, totalSamples / effectiveZoom])
    .range([margin.l, width - margin.r]);
  const allAmps = wavePts.flat().map(p => Math.abs(p.y));
  if (showPulse) allAmps.push(Math.abs(pulseAmp));
  const maxAmp = allAmps.length > 0 ? Math.max(...allAmps, 1) : 1;
  
  const yScale = d3.scaleLinear()
    .domain([-maxAmp * 1.1, maxAmp * 1.1])
    .range([height - margin.b, margin.t]);

  const line = d3.line().x(p => xScale(p.x)).y(p => yScale(p.y));
  // Pulse/carrier wave generation
  // Note: The phase calculation below assumes that 'pulseFreq' is the number of waveform cycles per 'samplesPerChar' samples.
  // If 'samplesPerChar' does not match the total number of samples, the actual frequency of the pulse may not align with the data waveforms.
  // To synchronize the pulse frequency with the data, ensure 'pulseFreq' and 'samplesPerChar' are set appropriately.
  const pulsePts = showPulse ? Array.from({ length: totalSamples }, (_, i) => {
    const phase = (2 * Math.PI * pulseFreq * i) / samplesPerChar;
    let y;
    switch (pulseType) {
      case "square":
        y = pulseAmp * (phase % (2 * Math.PI) < Math.PI ? 1 : -1);
        break;
      case "triangle":
        y = pulseAmp * (2 / Math.PI) * Math.asin(Math.sin(phase));
        break;
      case "sawtooth":
        y = pulseAmp * (2 * (phase / (2 * Math.PI) - Math.floor(0.5 + phase / (2 * Math.PI))));
        break;
      default:
        y = pulseAmp * Math.sin(phase);
    }
    return { x: i, y };
  }) : [];

  // Enhanced particle effects for pulse wave with animation and variety
  const pulseParticlePts = showPulse && pulseParticles > 0 ? 
    Array.from({ length: Math.floor(totalSamples * pulseParticles / 100) }, (_, i) => {
      const x = (i * totalSamples) / Math.floor(totalSamples * pulseParticles / 100);
      const pulseIdx = Math.floor(x);
      const y = pulseIdx < pulsePts.length ? pulsePts[pulseIdx].y : 0;
      
      // Add particle variety and animation properties using animationTime
      const particlePhase = (animationTime + i * 0.1) % (Math.PI * 2);
      const baseSize = pulseLineWidth * 0.8;
      const sizeVariation = Math.sin(particlePhase) * 0.3 + 1;
      const opacityVariation = Math.sin(particlePhase * 1.5) * 0.2 + 0.8;
      const offsetY = Math.sin(particlePhase * 2) * (pulseAmp * 0.1);
      
      return { 
        x, 
        y: y + offsetY, 
        size: baseSize * sizeVariation,
        opacity: opacityVariation,
        phase: particlePhase
      };
    }) : [];

  // Voltage scale positioning - halfway into buffer zones with custom X offset
  const scalePositions = {
    start: xScale(bufferSamples * 0.5), // Halfway into left buffer
    end: xScale(totalSamples - bufferSamples * 0.5), // Halfway into right buffer
    bufferMid: xScale(bufferSamples + (maxDataX - bufferSamples) / 2), // Center of data
  };
  const scaleX = (scalePositions[scalePos] || scalePositions.bufferMid) + scaleXOffset;

  // Helper functions
  const updateWave = (i, key, value) => {
    const newWaves = [...waves];
    newWaves[i] = { ...newWaves[i], [key]: value };
    setWaves(newWaves);
  };
  
  const addWave = () => {
    setWaves([...waves, {
      text: "",
      mode: "hex",
      sample: 1,
      phase: 0,
      colour: `#${Math.floor(Math.random()*16777215).toString(16).padStart(6, '0')}`,
      freq: .1,
      amp: 1,
      modulation: "AM",
      carrierFreq: 10,
      threshold: "half",
      labelOffset: 0,
      labelXOffset: 0,
      labelSnapTo: "center",
      showLabels: true,
      labelSize: 12,
      labelColor: "#00ff00", // MS-DOS green
      labelFont: "monospace",
      labelBold: false,
      labelItalic: false,
      labelUnderline: false,
      lineWidth: 2,
      lineType: "solid",
      lineEffect: "default", // New line effect property
      period: 1,
    }]);
  };

  const removeWave = (index) => {
    if (waves.length > 1) {
      setWaves(waves.filter((_, i) => i !== index));
    }
  };

  // Configuration management
  const saveDefaults = () => {
    const currentConfig = {
      waves,
      settings: {
        charsPerWave, samplesPerChar, bufferCycles, autoFit, zoom,
        pulseType, pulseAmp, pulseCol, pulseLineWidth, pulseLineType, pulseFreq,
        showPulse, pulseGlow, pulseGlowColor, pulseParticles, showVolt, scalePos, scaleXOffset, scaleCol,
        scaleLineWidth, scaleLineType, scaleLabel, scaleLabelCol, scaleLabelSize,
        scaleSteps, gridV, gridH, gridStep, bg, alpha, darkMode
      }
    };
    
    // Update the global DEFAULT_CONFIG object
    Object.assign(DEFAULT_CONFIG, currentConfig);
    
    // Also save to localStorage for persistence
    localStorage.setItem('waveform-defaults', JSON.stringify(currentConfig));
    alert('Current settings saved as new defaults and will be used for new sessions!');
  };

  const resetToDefaults = () => {
    const savedDefaults = localStorage.getItem('waveform-defaults');
    const config = savedDefaults ? JSON.parse(savedDefaults) : DEFAULT_CONFIG;
    
    setWaves(config.waves);
    setChars(config.settings.charsPerWave);
    setSamples(config.settings.samplesPerChar);
    setBuffer(config.settings.bufferCycles);
    setAutoFit(config.settings.autoFit);
    setZoom(config.settings.zoom);
    setPulseType(config.settings.pulseType);
    setPulseAmp(config.settings.pulseAmp);
    setPulseCol(config.settings.pulseCol);
    setPulseLineWidth(config.settings.pulseLineWidth);
    setPulseLineType(config.settings.pulseLineType);
    setPulseFreq(config.settings.pulseFreq);
    setShowPulse(config.settings.showPulse);
    setPulseGlow(config.settings.pulseGlow);
    setPulseGlowColor(config.settings.pulseGlowColor || "#00aaff");
    setPulseParticles(config.settings.pulseParticles);
    setShowVolt(config.settings.showVolt);
    setScalePos(config.settings.scalePos);
    setScaleXOffset(config.settings.scaleXOffset || 0);
    setScaleCol(config.settings.scaleCol);
    setScaleLineWidth(config.settings.scaleLineWidth);
    setScaleLineType(config.settings.scaleLineType);
    setScaleLabel(config.settings.scaleLabel);
    setScaleLabelCol(config.settings.scaleLabelCol);
    setScaleLabelSize(config.settings.scaleLabelSize);
    setScaleSteps(config.settings.scaleSteps);
    setGridV(config.settings.gridV);
    setGridH(config.settings.gridH);
    setGridStep(config.settings.gridStep);
    setBg(config.settings.bg);
    setAlpha(config.settings.alpha);
    setDarkMode(config.settings.darkMode !== undefined ? config.settings.darkMode : true);
  };
  // Enhanced export functions with 4K support
  // Supported formats: "svg", "png", "jpeg"
  const exportAs = (format) => {
    // Validate supported formats
    if (!["svg", "png", "jpeg"].includes(format)) {
      console.warn(`Unsupported export format: ${format}`);
      return;
    }
    const svg = document.getElementById("wave-svg");
    if (!svg) {
      console.error("SVG element not found");
      return;
    }

    // High-resolution scale factor for 4K export
    const scaleFactor = format === "svg" ? 1 : 4; // 4x scale for raster formats
    const exportWidth = width * scaleFactor;
    const exportHeight = height * scaleFactor;

    if (format === "svg") {
      const clone = svg.cloneNode(true);
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
      clone.setAttribute("width", width.toString());
      clone.setAttribute("height", height.toString());
      
      // Embed CSS styles directly into the SVG
      const style = document.createElement('style');
      style.textContent = `
        text { font-family: ${DOS_FONT}; }
        .filter-glow { filter: url(#pulse-glow); }
      `;
      clone.insertBefore(style, clone.firstChild);
      
      // Handle background transparency correctly
      const bgElement = clone.querySelector('rect[data-background]');
      if (bgElement) {
        if (alpha === 0) {
          bgElement.setAttribute('fill', 'none');
          bgElement.setAttribute('fill-opacity', '0');
        } else {
          bgElement.setAttribute('fill', bg);
          bgElement.setAttribute('fill-opacity', alpha.toString());
        }
      }

      // Ensure all styles are properly set
      const allElements = clone.querySelectorAll('*');
      allElements.forEach(el => {
        if (el.tagName === 'text') {
          el.setAttribute('font-family', DOS_FONT);
        }
      });
      
      // Remove axis labels from export
      const axisLabels = clone.querySelectorAll('text[data-axis-label]');
      axisLabels.forEach(label => label.remove());
      
      const svgData = new XMLSerializer().serializeToString(clone);
      const blob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
      saveAs(blob, "waveform.svg");
      return;
    }

    // For high-resolution raster formats (PNG, JPEG)
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    
    if (!ctx) {
      console.error("Failed to get canvas context");
      return;
    }
    
    canvas.width = exportWidth;
    canvas.height = exportHeight;
    
    // Create a properly scaled SVG for export
    const clone = svg.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
    clone.setAttribute("width", exportWidth.toString());
    clone.setAttribute("height", exportHeight.toString());
    clone.setAttribute("viewBox", `0 0 ${width} ${height}`);
    
    // Embed all necessary styles and filters
    let defs = clone.querySelector('defs');
    if (!defs) {
      defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
      clone.insertBefore(defs, clone.firstChild);
    }
    
    // Add enhanced glow filter if needed
    if (pulseGlow > 0 && showPulse) {
      const existingFilter = defs.querySelector('#pulse-glow');
      if (!existingFilter) {
        const glowFilter = document.createElementNS("http://www.w3.org/2000/svg", "filter");
        glowFilter.setAttribute("id", "pulse-glow");
        glowFilter.setAttribute("x", "-20%");
        glowFilter.setAttribute("y", "-20%");
        glowFilter.setAttribute("width", "140%");
        glowFilter.setAttribute("height", "140%");
        glowFilter.innerHTML = `
          <feGaussianBlur stdDeviation="${pulseGlow * 0.8}" result="coloredBlur1"/>
          <feGaussianBlur stdDeviation="${pulseGlow * 1.6}" result="coloredBlur2"/>
          <feFlood flood-color="${pulseGlowColor}" flood-opacity="0.8" result="glowColor1"/>
          <feFlood flood-color="${pulseGlowColor}" flood-opacity="0.4" result="glowColor2"/>
          <feComposite in="coloredBlur1" in2="glowColor1" operator="multiply" result="coloredGlow1"/>
          <feComposite in="coloredBlur2" in2="glowColor2" operator="multiply" result="coloredGlow2"/>
          <feMerge>
            <feMergeNode in="coloredGlow2"/>
            <feMergeNode in="coloredGlow1"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        `;
        defs.appendChild(glowFilter);
      }
    }
    
    // Handle background for raster export
    let bgRect = clone.querySelector('rect[data-background]');
    if (!bgRect) {
      bgRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      bgRect.setAttribute("data-background", "true");
      bgRect.setAttribute("x", "0");
      bgRect.setAttribute("y", "0");
      bgRect.setAttribute("width", width.toString());
      bgRect.setAttribute("height", height.toString());
      clone.insertBefore(bgRect, defs.nextSibling || clone.firstChild);
    }
    
    if (format === "png" && alpha === 0) {
      // Remove background completely for transparent PNG
      bgRect.remove();
    } else if (format === "jpeg") {
      // JPEG doesn't support transparency, always use solid background
      bgRect.setAttribute("fill", bg);
      bgRect.setAttribute("fill-opacity", "1");
    } else {
      bgRect.setAttribute("fill", bg);
      bgRect.setAttribute("fill-opacity", alpha.toString());
    }
    
    // Embed font styles
    let style = clone.querySelector('style');
    if (!style) {
      style = document.createElementNS("http://www.w3.org/2000/svg", "style");
      clone.insertBefore(style, clone.firstChild);
    }
    style.textContent = `
      text { font-family: ${DOS_FONT}; }
      .filter-glow { filter: url(#pulse-glow); }
    `;
    
    // Remove axis labels from export
    const axisLabels = clone.querySelectorAll('text[data-axis-label]');
    axisLabels.forEach(label => label.remove());
    
    const svgData = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    
    const img = new Image();
    img.onload = () => {
      try {
        // Set canvas context for high quality rendering
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        
        // Clear canvas with transparent background
        ctx.clearRect(0, 0, exportWidth, exportHeight);
        
        // Only fill background if not transparent PNG
        if (!(format === "png" && alpha === 0)) {
          ctx.fillStyle = bg;
          ctx.globalAlpha = format === "jpeg" ? 1 : alpha;
          ctx.fillRect(0, 0, exportWidth, exportHeight);
          ctx.globalAlpha = 1;
        }
        
        // Draw the SVG image at full resolution
        ctx.drawImage(img, 0, 0, exportWidth, exportHeight);
        URL.revokeObjectURL(url);
        
        canvas.toBlob((blob) => {
          if (blob) {
            const extension = format === "jpeg" ? "jpg" : "png";
            const resolution = scaleFactor === 4 ? "_4K" : "";
            saveAs(blob, `waveform${resolution}.${extension}`);
          } else {
            console.error("Failed to create blob from canvas");
          }
        }, `image/${format}`, format === "jpeg" ? 0.98 : 1.0);
      } catch (error) {
        console.error("Error during canvas export:", error);
        URL.revokeObjectURL(url);
      }
    };
    
    img.onerror = (error) => {
      console.error("Failed to load SVG image:", error);
      URL.revokeObjectURL(url);
    };
    
    // Add a timeout to prevent hanging
    setTimeout(() => {
      if (img.src === url) {
        console.error("Image load timeout");
        URL.revokeObjectURL(url);
      }
    }, 10000); // 10 second timeout
    
    img.src = url;
  };

  const exportData = () => {
    const data = {
      waves,
      settings: {
        charsPerWave, samplesPerChar, bufferCycles, autoFit, zoom,
        pulseType, pulseAmp, pulseCol, pulseLineWidth, pulseLineType, pulseFreq,
        showPulse, pulseGlow, pulseGlowColor, pulseParticles, showVolt, scalePos, scaleXOffset, scaleCol,
        scaleLineWidth, scaleLineType, scaleLabel, scaleLabelCol, scaleLabelSize,
        scaleSteps, gridV, gridH, gridStep, bg, alpha, darkMode
      }
    };
    saveAs(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), "waveform-config.json");
  };

  const waveControlGrid = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
    gap: 20,
    marginBottom: 20,
  };

  const controlGrid = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: 15,
    alignItems: "start",
  };

  // Theme-based styles
  const themeColors = darkMode ? {
    background: "linear-gradient(135deg, #0f1419 0%, #1a1f2e 50%, #23272f 100%)",
    sectionBg: "#23272f",
    inputBg: "#181b20",
    textColor: "#e3e6eb",
    headerColor: "#00aaff",
    borderColor: "#333",
  } : {
    background: "linear-gradient(135deg, #f0f4f8 0%, #e1e8ed 50%, #d6dde4 100%)",
    sectionBg: "#ffffff",
    inputBg: "#f8f9fa",
    textColor: "#2d3748",
    headerColor: "#2b6cb0",
    borderColor: "#cbd5e0",
  };

  const modernSectionThemed = {
    ...modernSection,
    background: themeColors.sectionBg,
    border: `1px solid ${themeColors.borderColor}`,
    color: themeColors.textColor,
  };

  const modernInputThemed = {
    ...modernInput,
    background: themeColors.inputBg,
    color: themeColors.textColor,
    border: `1px solid ${themeColors.borderColor}`,
  };

  const modernSelectThemed = {
    ...modernSelect,
    background: themeColors.inputBg,
    color: themeColors.textColor,
    border: `1px solid ${themeColors.borderColor}`,
  };

  return (
    <div
      ref={container}
      style={{
        fontFamily: DOS_FONT,
        color: themeColors.textColor,
        background: themeColors.background,
        minHeight: "100vh",
        padding: "20px",
        transition: "all 0.3s ease",
        position: "relative",
      }}
    >
      {/* Theme Toggle */}
      <button
        onClick={() => setDarkMode(!darkMode)}
        style={{
          position: "fixed",
          top: 20,
          left: 20,
          zIndex: 1000,
          background: darkMode ? "#333" : "#fff",
          color: darkMode ? "#fff" : "#333",
          border: `2px solid ${themeColors.borderColor}`,
          borderRadius: "50%",
          width: 50,
          height: 50,
          fontSize: 20,
          cursor: "pointer",
          boxShadow: "0 2px 10px rgba(0,0,0,0.2)",
          transition: "all 0.3s ease",
        }}
        title={`Switch to ${darkMode ? 'Light' : 'Dark'} Mode`}
      >
        {darkMode ? '☀️' : '🌙'}
      </button>

      <header style={{
        textAlign: "center",
        color: themeColors.headerColor,
        fontWeight: 900,
        fontSize: 42,
        letterSpacing: 2,
        margin: "0 0 40px 0",
        textShadow: `0 0 20px ${themeColors.headerColor}44`,
      }}>
        Advanced Waveform Generator & Modulator
      </header>

      {/* Global Controls */}
      <section style={modernSectionThemed}>
        <h2 style={{ color: themeColors.textColor, fontWeight: 700, marginBottom: 20, fontSize: 20 }}>
          Global Settings
        </h2>
        <div style={controlGrid}>
          <label style={modernLabel}>
            <span>Characters per Wave Cycle:</span>
            <input
              style={modernInputThemed}
              type="number"
              min={1}
              max={8}
              value={charsPerWave}
              onChange={e => setChars(+e.target.value)}
            />
          </label>
          <label style={modernLabel}>
            <span>Samples per Character:</span>
            <input
              style={modernInputThemed}
              type="number"
              min={20}
              max={500}
              step={10}
              value={samplesPerChar}
              onChange={e => setSamples(+e.target.value)}
            />
          </label>
          <label style={modernLabel}>
            <span>Buffer Cycles (0V zones):</span>
            <input
              style={modernInputThemed}
              type="number"
              min={0}
              max={10}
              value={bufferCycles}
              onChange={e => setBuffer(+e.target.value)}
            />
          </label>
          <label style={modernLabel}>
            <span>Auto-fit Zoom:</span>
            <button
              style={{
                ...modernButton,
                background: autoFit ? "linear-gradient(90deg,#0af,#08f)" : "#444",
                padding: "6px 12px",
                fontSize: 14,
                margin: 0,
              }}
              onClick={() => setAutoFit(!autoFit)}
            >
              {autoFit ? "ON" : "OFF"}
            </button>
          </label>
          {!autoFit && (
            <label style={modernLabel}>
              <span>Manual Zoom:</span>
              <input
                style={modernSlider}
                type="range"
                min={0.1}
                max={10}
                step={0.1}
                value={zoom}
                onChange={e => setZoom(+e.target.value)}
              />
              <span style={{ width: 60, textAlign: "right" }}>{zoom.toFixed(1)}x</span>
            </label>
          )}
        </div>
        <div style={{ marginTop: 15, display: "flex", gap: 10 }}>
          <button style={modernButton} onClick={saveDefaults}>Save as Defaults</button>
          <button style={modernButton} onClick={resetToDefaults}>Reset to Defaults</button>
        </div>
      </section>

      {/* Wave Controls */}
      <section style={modernSectionThemed}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h2 style={{ color: themeColors.headerColor, fontWeight: 700, fontSize: 20, margin: 0 }}>
            Waveform Channels ({waves.length})
          </h2>
          <div>
            <button style={modernButton} onClick={addWave}>Add Wave</button>
            <button style={modernButton} onClick={exportData}>Export Config</button>
          </div>
        </div>
        <div style={waveControlGrid}>
          {waves.map((w, i) => (
            <div key={i} style={{
              background: themeColors.inputBg,
              borderRadius: 12,
              padding: 20,
              border: `2px solid ${w.colour}44`,
              position: "relative",
              color: themeColors.textColor,
            }}>
              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 15,
              }}>
                <h3 style={{ color: w.colour, margin: 0, fontSize: 18 }}>
                  Channel {i + 1}
                </h3>
                {waves.length > 1 && (
                  <button
                    style={{
                      ...modernButton,
                      background: "#ff4444",
                      padding: "4px 8px",
                      fontSize: 12,
                      margin: 0,
                    }}
                    onClick={() => removeWave(i)}
                  >
                    Remove
                  </button>
                )}
              </div>
              
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <label style={modernLabel}>
                  <span>Input Text:</span>
                  <input
                    style={modernInputThemed}
                    placeholder="Enter text..."
                    value={w.text}
                    onChange={e => updateWave(i, "text", e.target.value)}
                  />
                </label>
                
                <label style={modernLabel}>
                  <span>Data Format:</span>
                  <select
                    style={modernSelectThemed}
                    value={w.mode}
                    onChange={e => updateWave(i, "mode", e.target.value)}
                  >
                    <option value="hex">Hexadecimal</option>
                    <option value="bin">Binary</option>
                  </select>
                </label>

                <label style={modernLabel}>
                  <span>Modulation Type:</span>
                  <select
                    style={modernSelectThemed}
                    value={w.modulation}
                    onChange={e => updateWave(i, "modulation", e.target.value)}
                  >
                    {MODULATION_TYPES.map(type => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </label>

                <label style={modernLabel}>
                  <span>Carrier Frequency:</span>
                  <input
                    style={modernInputThemed}
                    type="number"
                    step={0.5}
                    min={0.1}
                    value={w.carrierFreq}
                    onChange={e => updateWave(i, "carrierFreq", +e.target.value)}
                  />
                </label>

                <label style={modernLabel}>
                  <span>Base Frequency:</span>
                  <input
                    style={modernInputThemed}
                    type="number"
                    step={0.1}
                    min={0.1}
                    value={w.freq}
                    onChange={e => updateWave(i, "freq", +e.target.value)}
                  />
                </label>

                <label style={modernLabel}>
                  <span>Amplitude:</span>
                  <input
                    style={modernInputThemed}
                    type="number"
                    step={0.1}
                    min={0}
                    value={w.amp}
                    onChange={e => updateWave(i, "amp", +e.target.value)}
                  />
                </label>

                <label style={modernLabel}>
                  <span>Phase Shift:</span>
                  <select
                    style={modernSelectThemed}
                    value={w.phase}
                    onChange={e => updateWave(i, "phase", +e.target.value)}
                  >
                    {DEG_OPTIONS.map(deg => (
                      <option key={deg} value={deg * Math.PI / 180}>
                        {deg}°
                      </option>
                    ))}
                  </select>
                </label>

                <label style={modernLabel}>
                  <span>Wave Color:</span>
                  <input
                    style={{ ...modernInputThemed, width: 60, padding: 4 }}
                    type="color"
                    value={w.colour}
                    onChange={e => updateWave(i, "colour", e.target.value)}
                  />
                </label>

                {w.mode === "bin" && (
                  <label style={modernLabel}>
                    <span>Binary Threshold:</span>
                    <select
                      style={modernSelectThemed}
                      value={w.threshold}
                      onChange={e => updateWave(i, "threshold", e.target.value)}
                    >
                      {THRESHOLDS.map(t => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                )}

                <label style={modernLabel}>
                  <span>Line Width:</span>
                  <input
                    style={modernSlider}
                    type="range"
                    min={0.5}
                    max={8}
                    step={0.1}
                    value={w.lineWidth}
                    onChange={e => updateWave(i, "lineWidth", +e.target.value)}
                  />
                  <span style={{ width: 40, textAlign: "right" }}>{w.lineWidth}px</span>
                </label>

                <label style={modernLabel}>
                  <span>Line Style:</span>
                  <select
                    style={modernSelectThemed}
                    value={w.lineType}
                    onChange={e => updateWave(i, "lineType", e.target.value)}
                  >
                    {LINE_TYPES.map(type => (
                      <option key={type.value} value={type.value}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={modernLabel}>
                  <span>Line Effect:</span>
                  <select
                    style={modernSelectThemed}
                    value={w.lineEffect || "default"}
                    onChange={e => updateWave(i, "lineEffect", e.target.value)}
                  >
                    {LINE_EFFECTS.map(effect => (
                      <option key={effect.value} value={effect.value}>
                        {effect.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={modernLabel}>
                  <span>Period Multiplier:</span>
                  <input
                    style={modernInputThemed}
                    type="number"
                    step={0.1}
                    min={0.1}
                    max={5}
                    value={w.period || 1}
                    onChange={e => updateWave(i, "period", +e.target.value)}
                  />
                </label>

                <label style={modernLabel}>
                  <span>Label Y-Offset:</span>
                  <input
                    style={modernInputThemed}
                    type="number"
                    step={1}
                    value={w.labelOffset}
                    onChange={e => updateWave(i, "labelOffset", +e.target.value)}
                  />
                </label>

                <label style={modernLabel}>
                  <span>Show Labels:</span>
                  <input
                    type="checkbox"
                    checked={w.showLabels !== false}
                    onChange={e => updateWave(i, "showLabels", e.target.checked)}
                    style={{ accentColor: "#0af" }}
                  />
                </label>
              </div>

              {/* Label Controls - Show when labels are enabled */}
              {w.showLabels !== false && (
                <div style={{
                  marginTop: 15,
                  padding: 15,
                  background: `${w.colour}11`,
                  borderRadius: 8,
                  border: `1px solid ${w.colour}33`,
                }}>
                  <h4 style={{ 
                    color: w.colour, 
                    margin: "0 0 12px 0", 
                    fontSize: 14,
                    fontWeight: 600 
                  }}>
                    Label Settings
                  </h4>
                  
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <label style={modernLabel}>
                      <span>Label Size:</span>
                      <input
                        style={modernInputThemed}
                        type="number"
                        min={6}
                        max={24}
                        value={w.labelSize || 12}
                        onChange={e => updateWave(i, "labelSize", +e.target.value)}
                      />
                    </label>

                    <label style={modernLabel}>
                      <span>Label Color:</span>
                      <input
                        style={{ ...modernInputThemed, width: 60, padding: 4 }}
                        type="color"
                        value={w.labelColor || "#00ff00"}
                        onChange={e => updateWave(i, "labelColor", e.target.value)}
                      />
                    </label>

                    <label style={modernLabel}>
                      <span>Font Family:</span>
                      <select
                        style={modernSelectThemed}
                        value={w.labelFont || "monospace"}
                        onChange={e => updateWave(i, "labelFont", e.target.value)}
                      >
                        <option value="monospace">Monospace (DOS-like)</option>
                        <option value="Courier New, monospace">Courier New</option>
                        <option value="Consolas, monospace">Consolas</option>
                        <option value="Monaco, monospace">Monaco</option>
                        <option value="Lucida Console, monospace">Lucida Console</option>
                        <option value="DejaVu Sans Mono, monospace">DejaVu Sans Mono</option>
                        <option value="Liberation Mono, monospace">Liberation Mono</option>
                        <option value="Inconsolata, monospace">Inconsolata</option>
                        <option value="Source Code Pro, monospace">Source Code Pro</option>
                        <option value="Fira Code, monospace">Fira Code</option>
                        <option value="JetBrains Mono, monospace">JetBrains Mono</option>
                        <option value="Arial, sans-serif">Arial</option>
                        <option value="Helvetica, sans-serif">Helvetica</option>
                        <option value="Times New Roman, serif">Times New Roman</option>
                        <option value="Georgia, serif">Georgia</option>
                      </select>
                    </label>

                    <label style={modernLabel}>
                      <span>Text Style:</span>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}>
                          <input
                            type="checkbox"
                            checked={w.labelBold || false}
                            onChange={e => updateWave(i, "labelBold", e.target.checked)}
                            style={{ accentColor: "#0af" }}
                          />
                          <span style={{ fontWeight: "bold" }}>B</span>
                        </label>
                        <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}>
                          <input
                            type="checkbox"
                            checked={w.labelItalic || false}
                            onChange={e => updateWave(i, "labelItalic", e.target.checked)}
                            style={{ accentColor: "#0af" }}
                          />
                          <span style={{ fontStyle: "italic" }}>I</span>
                        </label>
                        <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}>
                          <input
                            type="checkbox"
                            checked={w.labelUnderline || false}
                            onChange={e => updateWave(i, "labelUnderline", e.target.checked)}
                            style={{ accentColor: "#0af" }}
                          />
                          <span style={{ textDecoration: "underline" }}>U</span>
                        </label>
                      </div>
                    </label>

                    <label style={modernLabel}>
                      <span>X Offset:</span>
                      <input
                        style={modernInputThemed}
                        type="number"
                        min={-100}
                        max={100}
                        step={1}
                        value={w.labelXOffset || 0}
                        onChange={e => updateWave(i, "labelXOffset", +e.target.value)}
                      />
                      <span style={{ fontSize: 12, opacity: 0.7, marginLeft: 8 }}>px</span>
                    </label>

                    <label style={modernLabel}>
                      <span>Y Offset:</span>
                      <input
                        style={modernInputThemed}
                        type="number"
                        min={-100}
                        max={100}
                        step={1}
                        value={w.labelOffset || 0}
                        onChange={e => updateWave(i, "labelOffset", +e.target.value)}
                      />
                      <span style={{ fontSize: 12, opacity: 0.7, marginLeft: 8 }}>px</span>
                    </label>

                    <label style={modernLabel}>
                      <span>Snap To:</span>
                      <select
                        style={modernSelectThemed}
                        value={w.labelSnapTo || "center"}
                        onChange={e => updateWave(i, "labelSnapTo", e.target.value)}
                      >
                        <option value="center">Center (0V)</option>
                        <option value="peak">Peak (Max)</option>
                        <option value="valley">Valley (Min)</option>
                      </select>
                    </label>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* SVG Display */}
      <section style={{
        ...modernSectionThemed,
        padding: 0,
      }}>
        <svg
          id="wave-svg"
          width={width}
          height={height}
          style={{
            borderRadius: 12,
            display: "block",
          }}
        >
          {/* Background */}
          <rect
            data-background="true"
            x={0}
            y={0}
            width={width}
            height={height}
            fill={
              alpha === 0
                ? "transparent"
                : `#${colorToHex6(bg)}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`
            }
          />

          {/* Grid */}
          {(gridV || gridH) && (
            <g stroke="#333" strokeWidth={0.5} opacity={0.6}>
              {gridV && d3.range(margin.l, width - margin.r, gridStep).map(x => (
                <line key={x} x1={x} y1={margin.t} x2={x} y2={height - margin.b} />
              ))}
              {gridH && d3.range(margin.t, height - margin.b, gridStep).map(y => (
                <line key={y} x1={margin.l} y1={y} x2={width - margin.r} y2={y} />
              ))}
            </g>
          )}

          {/* Zero line */}
          <line
            x1={margin.l}
            y1={yScale(0)}
            x2={width - margin.r}
            y2={yScale(0)}
            stroke="#666"
            strokeWidth={1}
            strokeDasharray="4,4"
          />

          {/* Pulse/carrier wave */}
          {showPulse && pulsePts.length > 0 && (
            <g>
              <defs>
                {pulseGlow > 0 && (
                  <filter id="pulse-glow" x="-50%" y="-50%" width="200%" height="200%">
                    {/* Create the outline/border glow effect using glow color, not line color */}
                    <feMorphology operator="dilate" radius={pulseGlow * 0.5} in="SourceGraphic" result="dilated"/>
                    <feGaussianBlur stdDeviation={pulseGlow * 0.8} in="dilated" result="blurred"/>
                    <feFlood floodColor={pulseGlowColor} floodOpacity="1" result="glowColor"/>
                    <feComposite in="blurred" in2="glowColor" operator="in" result="coloredGlow"/>
                    <feComposite in="coloredGlow" in2="SourceGraphic" operator="out" result="glowOnly"/>
                    {/* Apply additional blur layers for better glow effect */}
                    <feGaussianBlur stdDeviation={pulseGlow * 1.2} in="glowOnly" result="glowBlurred"/>
                    <feFlood floodColor={pulseGlowColor} floodOpacity="0.6" result="glowColor2"/>
                    <feComposite in="glowBlurred" in2="glowColor2" operator="in" result="outerGlow"/>
                    <feMerge>
                      <feMergeNode in="outerGlow"/>
                      <feMergeNode in="glowOnly"/>
                      <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                  </filter>
                )}
              </defs>
              
              <path
                d={line(pulsePts)}
                fill="none"
                stroke={pulseCol}
                strokeWidth={pulseLineWidth}
                strokeDasharray={LINE_TYPES.find(t => t.value === pulseLineType)?.dash}
                opacity={0.5}
                filter={pulseGlow > 0 ? "url(#pulse-glow)" : "none"}
              />
              
              {/* Enhanced particle effects with animation and variety */}
              {pulseParticlePts.map((pt, idx) => (
                <g key={idx}>
                  {/* Main particle with glow */}
                  <circle
                    cx={xScale(pt.x)}
                    cy={yScale(pt.y)}
                    r={pt.size}
                    fill={pulseCol}
                    opacity={pt.opacity}
                    filter={pulseGlow > 0 ? "url(#pulse-glow)" : "none"}
                  />
                  {/* Particle trail effect */}
                  <circle
                    cx={xScale(pt.x) - 2}
                    cy={yScale(pt.y)}
                    r={pt.size * 0.6}
                    fill={pulseCol}
                    opacity={pt.opacity * 0.4}
                  />
                  {/* Inner bright core */}
                  <circle
                    cx={xScale(pt.x)}
                    cy={yScale(pt.y)}
                    r={pt.size * 0.3}
                    fill="#ffffff"
                    opacity={pt.opacity * 0.8}
                  />
                </g>
              ))}
            </g>
          )}

          {/* Waveforms with enhanced line effects */}
          {wavePts.map((pts, idx) => {
            if (pts.length === 0) return null;
            const wave = waves[idx];
            const dash = LINE_TYPES.find(t => t.value === wave.lineType)?.dash;
            
            return (
              <g key={idx}>
                <defs>
                  {/* Shadow/Depth Effect */}
                  <filter id={`wave-shadow-${idx}`} x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="2" dy="2" stdDeviation="3" floodColor="#000000" floodOpacity="0.3"/>
                  </filter>
                  
                  {/* Neon Glow Effect */}
                  <filter id={`wave-neon-${idx}`} x="-50%" y="-50%" width="200%" height="200%">
                    <feMorphology operator="dilate" radius="1" in="SourceGraphic" result="dilated"/>
                    <feGaussianBlur stdDeviation="2" in="dilated" result="blurred"/>
                    <feFlood floodColor={wave.colour} floodOpacity="0.8" result="glowColor"/>
                    <feComposite in="blurred" in2="glowColor" operator="in" result="coloredGlow"/>
                    <feGaussianBlur stdDeviation="4" in="coloredGlow" result="outerGlow"/>
                    <feMerge>
                      <feMergeNode in="outerGlow"/>
                      <feMergeNode in="coloredGlow"/>
                      <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                  </filter>
                  
                  {/* Electric/Lightning Effect */}
                  <filter id={`wave-electric-${idx}`} x="-30%" y="-30%" width="160%" height="160%">
                    <feTurbulence baseFrequency="0.9" numOctaves="4" result="noise"/>
                    <feDisplacementMap in="SourceGraphic" in2="noise" scale="0.8"/>
                    <feGaussianBlur stdDeviation="0.5" result="electric"/>
                    <feFlood floodColor={wave.colour} floodOpacity="0.6" result="electricColor"/>
                    <feComposite in="electric" in2="electricColor" operator="in" result="coloredElectric"/>
                    <feMerge>
                      <feMergeNode in="coloredElectric"/>
                      <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                  </filter>
                </defs>
                
                {/* Determine which effect to apply */}
                <path
                  d={line(pts)}
                  fill="none"
                  stroke={wave.colour}
                  strokeWidth={wave.lineWidth}
                  strokeDasharray={dash}
                  filter={
                    wave.lineEffect === "shadow" ? `url(#wave-shadow-${idx})` :
                    wave.lineEffect === "neon" ? `url(#wave-neon-${idx})` :
                    wave.lineEffect === "electric" ? `url(#wave-electric-${idx})` :
                    "drop-shadow(0 0 3px #0008)"
                  }
                />
              </g>
            );
          })}

          {/* Voltage scale */}
          {showVolt && (
            <g stroke={scaleCol} strokeWidth={scaleLineWidth}>
              <line
                x1={scaleX}
                y1={yScale(-maxAmp)}
                x2={scaleX}
                y2={yScale(maxAmp)}
                strokeDasharray={LINE_TYPES.find(t => t.value === scaleLineType)?.dash}
              />
              {d3.range(0, scaleSteps + 1).map(i => {
                const voltage = (maxAmp * 2 * i) / scaleSteps - maxAmp;
                const yPos = yScale(voltage);
                return (
                  <g key={i}>
                    <line 
                      x1={scaleX - 6} 
                      y1={yPos} 
                      x2={scaleX + 6} 
                      y2={yPos}
                      strokeDasharray={LINE_TYPES.find(t => t.value === scaleLineType)?.dash}
                    />
                    <text
                      x={scaleX + 10}
                      y={yPos}
                      fill={scaleLabelCol}
                      fontSize={scaleLabelSize}
                      alignmentBaseline="middle"
                      fontFamily={DOS_FONT}
                    >
                      {voltage.toFixed(1)}
                    </text>
                  </g>
                );
              })}
              <text
                x={scaleX + 15}
                y={yScale(maxAmp) - 10}
                fill={scaleLabelCol}
                fontSize={scaleLabelSize + 2}
                fontFamily={DOS_FONT}
                fontWeight="bold"
              >
                {scaleLabel}
              </text>
            </g>
          )}

          {/* Data labels */}
          {wavePts.map((pts, waveIdx) => {
            if (!waves[waveIdx].showLabels) return null;
            
            return pts
              .filter((_, i) => i % samplesPerChar === Math.floor(samplesPerChar / 2))
              .map((p, labelIdx) => {
                // Calculate snap position based on wave data
                let snapY = yScale(0); // Default to center/0V
                const wave = waves[waveIdx];
                
                if (wave.labelSnapTo === "peak") {
                  // Find the peak (maximum) value in the current segment
                  const segmentStart = labelIdx * samplesPerChar;
                  const segmentEnd = Math.min(segmentStart + samplesPerChar, pts.length);
                  const segmentPts = pts.slice(segmentStart, segmentEnd);
                  const maxY = Math.max(...segmentPts.map(pt => pt.y));
                  snapY = yScale(maxY);
                } else if (wave.labelSnapTo === "valley") {
                  // Find the valley (minimum) value in the current segment
                  const segmentStart = labelIdx * samplesPerChar;
                  const segmentEnd = Math.min(segmentStart + samplesPerChar, pts.length);
                  const segmentPts = pts.slice(segmentStart, segmentEnd);
                  const minY = Math.min(...segmentPts.map(pt => pt.y));
                  snapY = yScale(minY);
                }

                // Build font styles
                const fontWeight = wave.labelBold ? "bold" : "normal";
                const fontStyle = wave.labelItalic ? "italic" : "normal";
                const textDecoration = wave.labelUnderline ? "underline" : "none";
                const fontFamily = wave.labelFont || "monospace";
                
                return (
                  <text
                    key={`${waveIdx}_${labelIdx}`}
                    x={xScale(p.x) + (wave.labelXOffset || 0)}
                    y={snapY + (wave.labelOffset || 0)}
                    fill={wave.labelColor || "#00ff00"}
                    fontSize={wave.labelSize || 12}
                    fontFamily={fontFamily}
                    fontWeight={fontWeight}
                    fontStyle={fontStyle}
                    textDecoration={textDecoration}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    style={{ pointerEvents: "none" }}
                  >
                    {p.label}
                  </text>
                );
              });
          })}

          {/* Axes labels */}
          <text
            x={width / 2}
            y={height - 20}
            fill={themeColors.textColor}
            fontSize={14}
            textAnchor="middle"
            fontFamily={DOS_FONT}
            data-axis-label="true"
          >
            Time (samples)
          </text>
          <text
            x={20}
            y={height / 2}
            fill={themeColors.textColor}
            fontSize={14}
            textAnchor="middle"
            fontFamily={DOS_FONT}
            transform={`rotate(-90, 20, ${height / 2})`}
            data-axis-label="true"
          >
            Amplitude
          </text>
        </svg>
      </section>

      {/* Display Controls */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 20 }}>
        {/* Pulse/Carrier Controls */}
        <section style={modernSectionThemed}>
          <h3 style={{ color: themeColors.headerColor, fontWeight: 700, marginBottom: 15 }}>
            Reference Signal
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label style={modernLabel}>
              <span>Show Reference:</span>
              <input
                type="checkbox"
                checked={showPulse}
                onChange={() => setShowPulse(!showPulse)}
                style={{ accentColor: "#0af" }}
              />
            </label>
            {showPulse && (
              <>
                <label style={modernLabel}>
                  <span>Waveform Type:</span>
                  <select
                    style={modernSelectThemed}
                    value={pulseType}
                    onChange={e => setPulseType(e.target.value)}
                  >
                    {PULSE_TYPES.map(type => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </label>
                <label style={modernLabel}>
                  <span>Amplitude:</span>
                  <input
                    style={modernInputThemed}
                    type="number"
                    step={0.1}
                    value={pulseAmp}
                    onChange={e => setPulseAmp(+e.target.value)}
                  />
                </label>
                <label style={modernLabel}>
                  <span>Frequency:</span>
                  <input
                    style={modernInputThemed}
                    type="number"
                    step={0.1}
                    value={pulseFreq}
                    onChange={e => setPulseFreq(+e.target.value)}
                  />
                </label>
                <label style={modernLabel}>
                  <span>Line Width:</span>
                  <input
                    style={modernSlider}
                    type="range"
                    min={0.5}
                    max={8}
                    step={0.1}
                    value={pulseLineWidth}
                    onChange={e => setPulseLineWidth(+e.target.value)}
                  />
                  <span style={{ width: 40, textAlign: "right" }}>{pulseLineWidth}px</span>
                </label>
                <label style={modernLabel}>
                  <span>Line Style:</span>
                  <select
                    style={modernSelectThemed}
                    value={pulseLineType}
                    onChange={e => setPulseLineType(e.target.value)}
                  >
                    {LINE_TYPES.map(type => (
                      <option key={type.value} value={type.value}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={modernLabel}>
                  <span>Glow Effect:</span>
                  <input
                    style={modernSlider}
                    type="range"
                    min={0}
                    max={10}
                    step={0.5}
                    value={pulseGlow}
                    onChange={e => setPulseGlow(+e.target.value)}
                  />
                  <span style={{ width: 40, textAlign: "right" }}>{pulseGlow}</span>
                </label>
                <label style={modernLabel}>
                  <span>Glow Color:</span>
                  <input
                    style={{ ...modernInputThemed, width: 60, padding: 4 }}
                    type="color"
                    value={pulseGlowColor}
                    onChange={e => setPulseGlowColor(e.target.value)}
                  />
                </label>
                <label style={modernLabel}>
                  <span>Particles (%):</span>
                  <input
                    style={modernSlider}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={pulseParticles}
                    onChange={e => setPulseParticles(+e.target.value)}
                  />
                  <span style={{ width: 40, textAlign: "right" }}>{pulseParticles}%</span>
                </label>
                <label style={modernLabel}>
                  <span>Line Color:</span>
                  <input
                    style={{ ...modernInputThemed, width: 60, padding: 4 }}
                    type="color"
                    value={pulseCol}
                    onChange={e => setPulseCol(e.target.value)}
                  />
                </label>
              </>
            )}
          </div>
        </section>

        {/* Enhanced Voltage Scale Controls */}
        <section style={modernSectionThemed}>
          <h3 style={{ color: themeColors.headerColor, fontWeight: 700, marginBottom: 15 }}>
            Voltage Scale
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label style={modernLabel}>
              <span>Show Scale:</span>
              <input
                type="checkbox"
                checked={showVolt}
                onChange={() => setShowVolt(!showVolt)}
                style={{ accentColor: "#0af" }}
              />
            </label>
            {showVolt && (
              <>
                <label style={modernLabel}>
                  <span>Position:</span>
                  <select
                    style={modernSelectThemed}
                    value={scalePos}
                    onChange={e => setScalePos(e.target.value)}
                  >
                    <option value="start">Left Buffer</option>
                    <option value="end">Right Buffer</option>
                    <option value="bufferMid">Center</option>
                  </select>
                </label>
                <label style={modernLabel}>
                  <span>X-Axis Offset:</span>
                  <input
                    style={modernInputThemed}
                    type="number"
                    min={-200}
                    max={200}
                    step={5}
                    value={scaleXOffset}
                    onChange={e => setScaleXOffset(+e.target.value)}
                  />
                  <span style={{ fontSize: 12, opacity: 0.7, marginLeft: 8 }}>px</span>
                </label>
                <label style={modernLabel}>
                  <span>Scale Steps:</span>
                  <input
                    style={modernInputThemed}
                    type="number"
                    min={4}
                    max={20}
                    value={scaleSteps}
                    onChange={e => setScaleSteps(+e.target.value)}
                  />
                </label>
                <label style={modernLabel}>
                  <span>Scale Color:</span>
                  <input
                    style={{ ...modernInputThemed, width: 60, padding: 4 }}
                    type="color"
                    value={scaleCol}
                    onChange={e => setScaleCol(e.target.value)}
                  />
                </label>
                <label style={modernLabel}>
                  <span>Line Width:</span>
                  <input
                    style={modernSlider}
                    type="range"
                    min={0.5}
                    max={8}
                    step={0.1}
                    value={scaleLineWidth}
                    onChange={e => setScaleLineWidth(+e.target.value)}
                  />
                  <span style={{ width: 40, textAlign: "right" }}>{scaleLineWidth}px</span>
                </label>
                <label style={modernLabel}>
                  <span>Line Style:</span>
                  <select
                    style={modernSelectThemed}
                    value={scaleLineType}
                    onChange={e => setScaleLineType(e.target.value)}
                  >
                    {LINE_TYPES.map(type => (
                      <option key={type.value} value={type.value}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={modernLabel}>
                  <span>Label:</span>
                  <input
                    style={modernInputThemed}
                    value={scaleLabel}
                    onChange={e => setScaleLabel(e.target.value)}
                  />
                </label>
                <label style={modernLabel}>
                  <span>Label Color:</span>
                  <input
                    style={{ ...modernInputThemed, width: 60, padding: 4 }}
                    type="color"
                    value={scaleLabelCol}
                    onChange={e => setScaleLabelCol(e.target.value)}
                  />
                </label>
                <label style={modernLabel}>
                  <span>Label Size:</span>
                  <input
                    style={modernInputThemed}
                    type="number"
                    min={8}
                    max={24}
                    value={scaleLabelSize}
                    onChange={e => setScaleLabelSize(+e.target.value)}
                  />
                </label>
              </>
            )}
          </div>
        </section>

        {/* Display Settings */}
        <section style={modernSectionThemed}>
          <h3 style={{ color: themeColors.headerColor, fontWeight: 700, marginBottom: 15 }}>
            Display Options
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label style={modernLabel}>
              <span>Vertical Grid:</span>
              <input
                type="checkbox"
                checked={gridV}
                onChange={() => setGridV(!gridV)}
                style={{ accentColor: "#0af" }}
              />
            </label>
            <label style={modernLabel}>
              <span>Horizontal Grid:</span>
              <input
                type="checkbox"
                checked={gridH}
                onChange={() => setGridH(!gridH)}
                style={{ accentColor: "#0af" }}
              />
            </label>
            {(gridV || gridH) && (
              <label style={modernLabel}>
                <span>Grid Spacing:</span>
                <input
                  style={modernInputThemed}
                  type="number"
                  min={10}
                  max={200}
                  value={gridStep}
                  onChange={e => setGridStep(+e.target.value)}
                />
              </label>
            )}
          </div>
        </section>

        {/* Background Controls */}
        <section style={modernSectionThemed}>
          <h3 style={{ color: themeColors.headerColor, fontWeight: 700, marginBottom: 15 }}>
            Background
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label style={modernLabel}>
              <span>Background Color:</span>
              <input
                style={{ ...modernInputThemed, width: 60, padding: 4 }}
                type="color"
                value={bg}
                onChange={e => setBg(e.target.value)}
              />
            </label>
            <label style={modernLabel}>
              <span>Opacity:</span>
              <input
                style={modernSlider}
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={alpha}
                onChange={e => setAlpha(+e.target.value)}
              />
              <span style={{ width: 40, textAlign: "right" }}>
                {alpha === 0 ? "Transparent" : `${Math.round(alpha * 100)}%`}
              </span>
            </label>
          </div>
        </section>
      </div>

      {/* Export Controls */}
      <div style={{ textAlign: "center", marginTop: 30 }}>
        <button onClick={() => exportAs("svg")} style={modernButton}>
          Export as SVG
        </button>
        <button onClick={() => exportAs("png")} style={modernButton}>
          Export as PNG (4K)
        </button>
        <button onClick={() => exportAs("jpeg")} style={modernButton}>
          Export as JPEG (4K)
        </button>
        <button onClick={exportData} style={modernButton}>
          Export Configuration
        </button>
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: none; }
        }
        svg path, svg text {
          transition: all 0.3s ease;
        }
        input:focus, select:focus {
          border-color: #00aaff !important;
          box-shadow: 0 0 8px #00aaff44;
        }
        section:hover {
          box-shadow: 0 4px 24px #00aaff22;
        }
        button:hover {
          transform: translateY(-1px);
          box-shadow: 0 4px 16px #00aaff44;
        }
      `}</style>
    </div>
  );
}
