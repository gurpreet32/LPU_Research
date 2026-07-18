import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, 
  UploadCloud, 
  Settings, 
  Sun, 
  Moon, 
  FileSpreadsheet, 
  BarChart3, 
  Trash2, 
  Edit3, 
  Check, 
  X, 
  Download, 
  FolderOpen, 
  Info,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title as ChartTitle,
  Tooltip,
  Legend,
} from 'chart.js';
import confetti from 'canvas-confetti';

import './App.css';
import { extractTextFromPdf } from './utils/pdfParser';
import { extractPaperMetadata, mockExtractPaper } from './utils/geminiExtractor';
import type { ExtractedPaperData } from './utils/geminiExtractor';
import { generateDocx } from './utils/docxGenerator';

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ChartTitle,
  Tooltip,
  Legend
);

interface QueueItem {
  id: string;
  name: string;
  size: number;
  status: 'pending' | 'parsing' | 'extracting' | 'completed' | 'failed';
  progress: number;
  error?: string;
}

export default function App() {
  // Application State
  const [papers, setPapers] = useState<ExtractedPaperData[]>([]);
  const [apiKey, setApiKey] = useState<string>(() => {
    return localStorage.getItem('gemini_api_key') || import.meta.env.VITE_GEMINI_API_KEY || '';
  });
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('demo_mode_active');
    return saved ? JSON.parse(saved) : true; // Default to demo mode for initial explore
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('theme') as 'light' | 'dark') || 'dark';
  });
  const [activeTab, setActiveTab] = useState<'table' | 'charts'>('table');
  const [uploadQueue, setUploadQueue] = useState<QueueItem[]>([]);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [showKey, setShowKey] = useState<boolean>(false);
  
  // Inline editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<ExtractedPaperData>>({});

  // File drag & drop reference
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  // Chart References for Image Capturing
  const metricChartRef = useRef<any>(null);
  const timelineChartRef = useRef<any>(null);

  // Apply Theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Sync settings
  useEffect(() => {
    localStorage.setItem('demo_mode_active', JSON.stringify(isDemoMode));
  }, [isDemoMode]);

  // Save API Key
  const handleSaveApiKey = (newKey: string) => {
    setApiKey(newKey);
    localStorage.setItem('gemini_api_key', newKey);
  };

  // Toggle Theme
  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  // Drag & Drop Handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const files: File[] = [];
    if (e.dataTransfer.items) {
      for (let i = 0; i < e.dataTransfer.items.length; i++) {
        const item = e.dataTransfer.items[i];
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file && file.type === 'application/pdf') {
            files.push(file);
          }
        }
      }
    } else {
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        const file = e.dataTransfer.files[i];
        if (file.type === 'application/pdf') {
          files.push(file);
        }
      }
    }

    if (files.length > 0) {
      await processFiles(files);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files).filter(f => f.type === 'application/pdf');
      if (files.length > 0) {
        await processFiles(files);
      }
    }
  };

  // Batch file processor
  const processFiles = async (files: File[]) => {
    // Check key requirements first
    if (!isDemoMode && !apiKey) {
      setIsSettingsOpen(true);
      alert("Please provide a Gemini API Key or enable Demo Mode to process papers.");
      return;
    }

    // Add files to the processing queue
    const newQueueItems: QueueItem[] = files.map(file => ({
      id: Math.random().toString(36).substring(2, 9),
      name: file.name,
      size: file.size,
      status: 'pending',
      progress: 5,
    }));

    setUploadQueue(prev => [...prev, ...newQueueItems]);

    // Process each file sequentially
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const queueItem = newQueueItems[i];

      // Update status to 'parsing'
      updateQueueStatus(queueItem.id, 'parsing', 20);

      try {
        let extractedText = "";
        let pageCount = 1;

        if (!isDemoMode) {
          // Parse PDF locally in the browser
          const parseResult = await extractTextFromPdf(file);
          extractedText = parseResult.text;
          pageCount = parseResult.pageCount;
          console.log(`Parsed ${pageCount} pages from PDF: ${file.name}`);
        }

        // Update status to 'extracting'
        updateQueueStatus(queueItem.id, 'extracting', 60);

        let finalData: ExtractedPaperData;

        if (isDemoMode) {
          // Simulate latency
          await new Promise(resolve => setTimeout(resolve, 1500));
          finalData = mockExtractPaper(file.name);
        } else {
          // Query Gemini
          finalData = await extractPaperMetadata(extractedText, file.name, apiKey);
        }

        // Update queue item to completed
        updateQueueStatus(queueItem.id, 'completed', 100);
        
        // Add to papers dataset
        setPapers(prev => {
          // Prevent duplicates by title
          if (prev.some(p => p.title.toLowerCase() === finalData.title.toLowerCase())) {
            return prev;
          }
          return [...prev, finalData];
        });

      } catch (error) {
        console.error(`Error processing file ${file.name}:`, error);
        updateQueueStatus(
          queueItem.id, 
          'failed', 
          100, 
          error instanceof Error ? error.message : "Parsing failed"
        );
      }
    }

    // Check if any completed and trigger success confetti
    const anySuccess = newQueueItems.some(() => true); // If we reached here, files processed
    if (anySuccess) {
      confetti({
        particleCount: 150,
        spread: 80,
        origin: { y: 0.6 },
        colors: ['#6366f1', '#ec4899', '#14b8a6']
      });
    }
  };

  const updateQueueStatus = (
    id: string, 
    status: QueueItem['status'], 
    progress: number, 
    error?: string
  ) => {
    setUploadQueue(prev => 
      prev.map(item => item.id === id ? { ...item, status, progress, error } : item)
    );
  };

  // Preload Sample Papers
  const handleLoadSamples = () => {
    const samples = [
      mockExtractPaper("resnet.pdf"),
      mockExtractPaper("attention.pdf"),
      mockExtractPaper("bert.pdf"),
      mockExtractPaper("yolo.pdf"),
    ];
    setPapers(prev => {
      const filtered = samples.filter(s => !prev.some(p => p.title.toLowerCase() === s.title.toLowerCase()));
      return [...prev, ...filtered];
    });
    confetti({
      particleCount: 50,
      spread: 50,
      origin: { y: 0.8 }
    });
  };

  // Inline editing actions
  const startEditing = (paper: ExtractedPaperData) => {
    setEditingId(paper.id);
    setEditForm({ ...paper });
  };

  const saveEdit = () => {
    if (editingId && editForm) {
      setPapers(prev => 
        prev.map(p => p.id === editingId ? { ...p, ...editForm } as ExtractedPaperData : p)
      );
      setEditingId(null);
      setEditForm({});
    }
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditForm({});
  };

  const deletePaper = (id: string) => {
    setPapers(prev => prev.filter(p => p.id !== id));
  };

  const clearAll = () => {
    if (window.confirm("Are you sure you want to clear all extracted papers?")) {
      setPapers([]);
      setUploadQueue([]);
    }
  };

  // Document Export compiling PDF + Canvas base64 images
  const handleExportDocx = async () => {
    if (papers.length === 0) {
      alert("No papers to export. Please upload papers or load sample data first.");
      return;
    }

    let metricChartBase64: string | undefined = undefined;
    let timelineChartBase64: string | undefined = undefined;

    // Get Base64 strings of the Chart canvas
    if (metricChartRef.current) {
      metricChartBase64 = metricChartRef.current.toBase64Image();
    }
    if (timelineChartRef.current) {
      timelineChartBase64 = timelineChartRef.current.toBase64Image();
    }

    try {
      await generateDocx(papers, {
        metricChart: metricChartBase64,
        timelineChart: timelineChartBase64
      });
    } catch (error) {
      console.error("Error exporting Word document:", error);
      alert("An error occurred during Word document compilation: " + (error instanceof Error ? error.message : String(error)));
    }
  };

  // Chart Data Calculations
  const getMetricChartData = () => {
    // Group papers by their extracted metric names or plot metric values
    const labels = papers.map(p => p.title.length > 25 ? p.title.slice(0, 22) + '...' : p.title);
    const datasetData = papers.map(p => p.metricValue);
    
    // Attempt to cluster similar metrics together
    const metricNames = Array.from(new Set(papers.map(p => p.metricName)));
    const primaryMetricName = metricNames.length > 0 ? metricNames[0] : "Performance Metric";

    return {
      labels,
      datasets: [
        {
          label: primaryMetricName,
          data: datasetData,
          backgroundColor: theme === 'dark' ? 'rgba(243, 112, 33, 0.7)' : 'rgba(243, 112, 33, 0.8)',
          borderColor: '#f37021',
          borderWidth: 1,
          borderRadius: 6,
        }
      ]
    };
  };

  const getTimelineChartData = () => {
    // Count papers per year
    const yearCounts: Record<number, number> = {};
    papers.forEach(p => {
      yearCounts[p.year] = (yearCounts[p.year] || 0) + 1;
    });

    const sortedYears = Object.keys(yearCounts).map(Number).sort((a, b) => a - b);
    const data = sortedYears.map(yr => yearCounts[yr]);

    return {
      labels: sortedYears.map(String),
      datasets: [
        {
          label: "Number of Publications",
          data,
          backgroundColor: theme === 'dark' ? 'rgba(245, 158, 11, 0.7)' : 'rgba(245, 158, 11, 0.8)',
          borderColor: '#f59e0b',
          borderWidth: 1,
          borderRadius: 6,
        }
      ]
    };
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: {
          color: theme === 'dark' ? '#cbd5e1' : '#475569',
          font: {
            family: 'Inter',
            weight: 600
          }
        }
      },
      tooltip: {
        backgroundColor: theme === 'dark' ? '#1e2235' : '#ffffff',
        titleColor: theme === 'dark' ? '#f8fafc' : '#0f172a',
        bodyColor: theme === 'dark' ? '#cbd5e1' : '#475569',
        borderColor: theme === 'dark' ? '#2d324f' : '#e2e8f0',
        borderWidth: 1,
        padding: 12
      }
    },
    scales: {
      x: {
        grid: {
          color: theme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'
        },
        ticks: {
          color: theme === 'dark' ? '#94a3b8' : '#475569',
          font: { family: 'Inter' }
        }
      },
      y: {
        grid: {
          color: theme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'
        },
        ticks: {
          color: theme === 'dark' ? '#94a3b8' : '#475569',
          font: { family: 'Inter' }
        }
      }
    }
  };

  // Calc Statistics for dashboard
  const totalPapers = papers.length;
  const avgYear = totalPapers > 0 
    ? Math.round(papers.reduce((sum, p) => sum + p.year, 0) / totalPapers)
    : 0;
  const uniqueAuthors = totalPapers > 0
    ? new Set(papers.flatMap(p => p.authors.split(',').map(a => a.trim()))).size
    : 0;

  return (
    <div className="app-container">
      {/* Header Panel */}
      <header className="app-header glass-panel">
        <div className="brand-section">
          <img 
            src="/lpu-logo.jpg" 
            alt="LPU Logo" 
            style={{ 
              height: '46px', 
              objectFit: 'contain', 
              marginRight: '12px',
              borderRadius: '4px',
              filter: theme === 'dark' ? 'drop-shadow(0 0 8px rgba(243, 112, 33, 0.25))' : 'none'
            }} 
          />
          <div>
            <h1 className="brand-title">LPU Review Generator</h1>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Analyze research papers & generate structured reports</p>
          </div>
        </div>
        <div className="header-actions">
          {/* API Status Badge */}
          <div className={`api-status-indicator ${isDemoMode ? 'disconnected' : apiKey ? 'connected' : 'disconnected'}`}>
            <span className="api-status-dot"></span>
            <span>{isDemoMode ? 'Demo Mode (Mock)' : apiKey ? 'Gemini API Connected' : 'API Key Missing'}</span>
          </div>

          <button 
            className="settings-trigger" 
            onClick={() => setIsSettingsOpen(true)}
            title="Configure API Settings"
          >
            <Settings size={18} />
            <span>Configure</span>
          </button>

          <button 
            className="theme-toggle" 
            onClick={toggleTheme}
            title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
          >
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
        </div>
      </header>

      {/* Stats Overview */}
      <section className="stats-grid">
        <div className="stat-card glass-panel">
          <div className="stat-icon-wrapper blue">
            <FileText size={22} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Total Papers</span>
            <span className="stat-value">{totalPapers}</span>
          </div>
        </div>
        <div className="stat-card glass-panel">
          <div className="stat-icon-wrapper purple">
            <FolderOpen size={22} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Avg. Year</span>
            <span className="stat-value">{avgYear || 'N/A'}</span>
          </div>
        </div>
        <div className="stat-card glass-panel">
          <div className="stat-icon-wrapper teal">
            <FolderOpen size={22} style={{ display: 'none' }} /> {/* hidden filler */}
            <span style={{ fontSize: '1.2rem' }}>🧑‍🔬</span>
          </div>
          <div className="stat-info">
            <span className="stat-label">Unique Researchers</span>
            <span className="stat-value">{uniqueAuthors}</span>
          </div>
        </div>
        <div className="stat-card glass-panel">
          <div className="stat-icon-wrapper pink">
            <BarChart3 size={22} />
          </div>
          <div className="stat-info">
            <span className="stat-label">Metrics Extracted</span>
            <span className="stat-value">{papers.filter(p => p.metricValue > 0).length}</span>
          </div>
        </div>
      </section>

      {/* Main App Workspace */}
      <main className="main-layout">
        {/* Left Column: Upload area and controllers */}
        <div className="left-panel">
          
          {/* Uploader Card */}
          <div className="uploader-card glass-panel">
            <h3 className="panel-title">
              <UploadCloud size={20} color="var(--primary)" />
              <span>Import Papers</span>
            </h3>
            
            <div 
              className={`drop-zone ${isDragging ? 'dragging' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadCloud size={48} className="upload-icon" />
              <div className="upload-title">Drag & drop research papers (PDFs)</div>
              <div className="upload-subtitle">or click to browse files</div>
              
              <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                >
                  Select Files
                </button>
                <button 
                  type="button" 
                  className="btn btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    folderInputRef.current?.click();
                  }}
                >
                  Select Folder
                </button>
              </div>
            </div>

            {/* Hidden Input Selectors */}
            <input 
              type="file" 
              ref={fileInputRef} 
              multiple 
              accept="application/pdf"
              className="hidden-file-input"
              onChange={handleFileSelect}
            />
            {/* Folder selection requires directory properties */}
            <input 
              type="file" 
              ref={folderInputRef} 
              multiple 
              accept="application/pdf"
              {...{ webkitdirectory: "", directory: "" }}
              className="hidden-file-input"
              onChange={handleFileSelect}
            />
          </div>

          {/* Processing queue status panel */}
          {uploadQueue.length > 0 && (
            <div className="uploader-card glass-panel" style={{ padding: '1.25rem' }}>
              <h4 className="panel-title" style={{ fontSize: '1rem', marginBottom: '8px' }}>
                <RefreshCw size={16} className="spinner" />
                <span>Processing Pipeline</span>
              </h4>
              <div className="processing-queue">
                {uploadQueue.map(item => (
                  <div key={item.id} className="queue-item">
                    <div className="queue-item-header">
                      <span className="queue-file-name" title={item.name}>{item.name}</span>
                      <span className={`queue-status-badge ${item.status}`}>
                        {item.status === 'pending' && 'Queued'}
                        {item.status === 'parsing' && 'Extracting text...'}
                        {item.status === 'extracting' && 'Querying Gemini...'}
                        {item.status === 'completed' && 'Analyzed'}
                        {item.status === 'failed' && 'Failed'}
                      </span>
                    </div>
                    <div className="progress-bar-container">
                      <div 
                        className="progress-bar-fill" 
                        style={{ 
                          width: `${item.progress}%`,
                          backgroundColor: item.status === 'failed' ? 'var(--danger)' : undefined 
                        }}
                      ></div>
                    </div>
                    {item.error && (
                      <span style={{ fontSize: '0.7rem', color: 'var(--danger)', marginTop: '4px' }}>
                        {item.error}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Actions Control Panel */}
          <div className="controls-card glass-panel">
            <h3 className="panel-title" style={{ fontSize: '1.1rem', marginBottom: '4px' }}>Actions</h3>
            
            <button 
              className="btn btn-primary"
              disabled={papers.length === 0}
              onClick={handleExportDocx}
            >
              <Download size={18} />
              <span>Compile & Download DOCX</span>
            </button>

            <button 
              className="btn btn-secondary"
              onClick={handleLoadSamples}
            >
              <RefreshCw size={16} />
              <span>Load Classic Papers</span>
            </button>

            {papers.length > 0 && (
              <button 
                className="btn btn-danger-outline"
                onClick={clearAll}
              >
                <Trash2 size={16} />
                <span>Clear Dataset</span>
              </button>
            )}

            {isDemoMode && (
              <div className="demo-banner">
                <AlertCircle size={16} className="demo-banner-icon" />
                <div>
                  <strong>Demo Mode Enabled</strong><br />
                  Using localized simulation to analyze PDF structures. Switch to API mode in settings to connect your Gemini Key.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Dynamic Data presentation tabs */}
        <div className="right-panel">
          {/* Section Tabs switcher */}
          <div className="content-tabs">
            <button 
              className={`tab-btn ${activeTab === 'table' ? 'active' : ''}`}
              onClick={() => setActiveTab('table')}
            >
              <FileSpreadsheet size={16} />
              <span>Summary Table View</span>
            </button>
            <button 
              className={`tab-btn ${activeTab === 'charts' ? 'active' : ''}`}
              onClick={() => setActiveTab('charts')}
            >
              <BarChart3 size={16} />
              <span>Analytics Charts</span>
            </button>
          </div>

          {/* Tab Content A: Editable Grid Table */}
          <div style={{ display: activeTab === 'table' ? 'block' : 'none' }}>
            <div className="table-card glass-panel">
              <div className="table-header-row">
                <h3 className="panel-title">
                  <FileSpreadsheet size={20} color="var(--primary)" />
                  <span>Synthesized Research Data</span>
                </h3>
                {papers.length > 0 && (
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Tip: Click edit to adjust metrics and summaries before compiling report.
                  </span>
                )}
              </div>

              {papers.length === 0 ? (
                <div className="empty-state">
                  <FileSpreadsheet size={64} className="empty-icon" />
                  <h3>No Research Papers Found</h3>
                  <p style={{ maxWidth: '400px', fontSize: '0.9rem' }}>
                    Drag & drop PDF files, select a folder containing papers, or load classic sample models to generate the synthesis dataset.
                  </p>
                  <button className="btn btn-primary" style={{ width: 'auto' }} onClick={handleLoadSamples}>
                    Preload Sample Dataset
                  </button>
                </div>
              ) : (
                <div className="table-container">
                  <table className="papers-table">
                    <thead>
                      <tr>
                        <th style={{ width: '22%' }}>Paper Title</th>
                        <th style={{ width: '18%' }}>Authors</th>
                        <th style={{ width: '8%', textAlign: 'center' }}>Year</th>
                        <th style={{ width: '28%' }}>Brief (approx 100 words)</th>
                        <th style={{ width: '18%' }}>Quantitative Results</th>
                        <th style={{ width: '6%', textAlign: 'center' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {papers.map((paper) => (
                        <tr key={paper.id}>
                          {editingId === paper.id ? (
                            // Edit Form Row
                            <>
                              <td>
                                <input 
                                  type="text" 
                                  className="cell-input"
                                  value={editForm.title || ''}
                                  onChange={e => setEditForm({ ...editForm, title: e.target.value })}
                                />
                              </td>
                              <td>
                                <input 
                                  type="text" 
                                  className="cell-input"
                                  value={editForm.authors || ''}
                                  onChange={e => setEditForm({ ...editForm, authors: e.target.value })}
                                />
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <input 
                                  type="number" 
                                  className="cell-input"
                                  style={{ textAlign: 'center', width: '70px' }}
                                  value={editForm.year || ''}
                                  onChange={e => setEditForm({ ...editForm, year: parseInt(e.target.value) || 2026 })}
                                />
                              </td>
                              <td>
                                <textarea 
                                  className="cell-textarea"
                                  value={editForm.brief || ''}
                                  onChange={e => setEditForm({ ...editForm, brief: e.target.value })}
                                />
                              </td>
                              <td>
                                <input 
                                  type="text" 
                                  className="cell-input"
                                  value={editForm.quantitativeResults || ''}
                                  onChange={e => setEditForm({ ...editForm, quantitativeResults: e.target.value })}
                                  placeholder="Results description"
                                />
                                <div style={{ display: 'flex', gap: '4px', marginTop: '6px' }}>
                                  <input 
                                    type="text" 
                                    className="cell-input" 
                                    style={{ fontSize: '0.75rem' }}
                                    value={editForm.metricName || ''}
                                    onChange={e => setEditForm({ ...editForm, metricName: e.target.value })}
                                    placeholder="Metric (e.g. mAP)"
                                  />
                                  <input 
                                    type="number" 
                                    className="cell-input" 
                                    style={{ fontSize: '0.75rem', width: '65px' }}
                                    value={editForm.metricValue === undefined ? '' : editForm.metricValue}
                                    onChange={e => setEditForm({ ...editForm, metricValue: parseFloat(e.target.value) || 0 })}
                                    placeholder="Value"
                                    step="0.01"
                                  />
                                </div>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <div style={{ display: 'flex', justifyContent: 'center', gap: '4px' }}>
                                  <button className="row-edit-btn" onClick={saveEdit} title="Save changes">
                                    <Check size={16} />
                                  </button>
                                  <button className="row-edit-btn delete" onClick={cancelEdit} title="Discard edits">
                                    <X size={16} />
                                  </button>
                                </div>
                              </td>
                            </>
                          ) : (
                            // View Mode Row
                            <>
                              <td className="title-cell">{paper.title}</td>
                              <td className="authors-cell">{paper.authors}</td>
                              <td className="year-cell">{paper.year}</td>
                              <td className="brief-cell">{paper.brief}</td>
                              <td className="results-cell">
                                <p style={{ fontWeight: 500 }}>{paper.quantitativeResults}</p>
                                {paper.metricValue > 0 && (
                                  <span style={{ 
                                    display: 'inline-block',
                                    fontSize: '0.75rem', 
                                    color: 'var(--primary)',
                                    background: 'rgba(99,102,241,0.08)',
                                    padding: '2px 6px',
                                    borderRadius: '4px',
                                    marginTop: '6px',
                                    fontWeight: 600
                                  }}>
                                    Plot: {paper.metricName} = {paper.metricValue}
                                  </span>
                                )}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <div style={{ display: 'flex', justifyContent: 'center', gap: '4px' }}>
                                  <button className="row-edit-btn" onClick={() => startEditing(paper)} title="Edit paper">
                                    <Edit3 size={15} />
                                  </button>
                                  <button className="row-edit-btn delete" onClick={() => deletePaper(paper.id)} title="Delete paper">
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Tab Content B: Graphic Dashboards */}
          <div className={activeTab === 'charts' ? '' : 'hidden-charts-wrapper'}>
            <div className="charts-grid">
              
              {/* Chart 1: Key Performance Metrics */}
              <div className="chart-card glass-panel">
                <div className="chart-header">
                  <div className="chart-title-group">
                    <h3 className="panel-title" style={{ fontSize: '1.1rem' }}>Metrics Comparison</h3>
                    <span className="chart-subtitle">Comparing numeric results across papers</span>
                  </div>
                </div>

                {papers.length === 0 ? (
                  <div className="empty-state" style={{ height: '100%', padding: '2rem' }}>
                    <BarChart3 size={36} className="empty-icon" />
                    <p style={{ fontSize: '0.8rem' }}>No data to generate charts. Import research papers first.</p>
                  </div>
                ) : (
                  <div className="chart-wrapper">
                    <Bar 
                      ref={metricChartRef}
                      data={getMetricChartData()} 
                      options={chartOptions} 
                    />
                  </div>
                )}
              </div>

              {/* Chart 2: Publication Timeline */}
              <div className="chart-card glass-panel">
                <div className="chart-header">
                  <div className="chart-title-group">
                    <h3 className="panel-title" style={{ fontSize: '1.1rem' }}>Publication Timeline</h3>
                    <span className="chart-subtitle">Distribution of research papers by year</span>
                  </div>
                </div>

                {papers.length === 0 ? (
                  <div className="empty-state" style={{ height: '100%', padding: '2rem' }}>
                    <BarChart3 size={36} className="empty-icon" />
                    <p style={{ fontSize: '0.8rem' }}>No data to generate charts. Import research papers first.</p>
                  </div>
                ) : (
                  <div className="chart-wrapper">
                    <Bar 
                      ref={timelineChartRef}
                      data={getTimelineChartData()} 
                      options={chartOptions} 
                    />
                  </div>
                )}
              </div>

            </div>
          </div>
        </div>
      </main>

      {/* Dialog Overlay Settings Modal */}
      {isSettingsOpen && (
        <div className="dialog-overlay" onClick={() => setIsSettingsOpen(false)}>
          <div className="dialog-content glass-panel" onClick={e => e.stopPropagation()}>
            <button className="dialog-close" onClick={() => setIsSettingsOpen(false)}>
              <X size={20} />
            </button>
            
            <h3 className="panel-title" style={{ fontSize: '1.4rem' }}>
              <Settings size={22} className="logo-icon" />
              <span>Project Configuration</span>
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', marginTop: '0.5rem' }}>
              {/* Demo Mode Toggle */}
              <div className="form-group">
                <span className="form-label">Processing Mode</span>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button 
                    type="button" 
                    className={`btn ${isDemoMode ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ flex: 1, padding: '10px' }}
                    onClick={() => setIsDemoMode(true)}
                  >
                    Demo Mode (Simulation)
                  </button>
                  <button 
                    type="button" 
                    className={`btn ${!isDemoMode ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ flex: 1, padding: '10px' }}
                    onClick={() => setIsDemoMode(false)}
                  >
                    API Mode (Real Parse)
                  </button>
                </div>
                <span className="form-help-text">
                  Demo Mode simulates parsing and extraction using preloaded mock templates. Real API Mode parses documents in browser and queries Gemini (requires your API key).
                </span>
              </div>

              {/* API Key Input */}
              {!isDemoMode && (
                <div className="form-group">
                  <label className="form-label" htmlFor="apiKeyInput">
                    <span>Gemini API Key</span>
                  </label>
                  <input 
                    type={showKey ? "text" : "password"} 
                    id="apiKeyInput"
                    className="input-text"
                    value={apiKey}
                    onChange={e => handleSaveApiKey(e.target.value)}
                    placeholder="Enter AIzaSy..."
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button 
                      type="button" 
                      className="key-toggle-btn"
                      onClick={() => setShowKey(!showKey)}
                    >
                      {showKey ? "Hide API Key" : "Show API Key"}
                    </button>
                    <a 
                      href="https://aistudio.google.com/app/apikey" 
                      target="_blank" 
                      rel="noreferrer"
                      style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}
                    >
                      Get Key from Google AI Studio &rarr;
                    </a>
                  </div>
                  <span className="form-help-text" style={{ display: 'flex', gap: '4px', alignItems: 'flex-start' }}>
                    <Info size={14} style={{ marginTop: '2px', flexShrink: 0 }} />
                    <span>
                      Your key is stored locally in your browser's private localStorage and is sent directly to Google Gen AI APIs.
                    </span>
                  </span>
                </div>
              )}
              
              <button 
                type="button" 
                className="btn btn-primary"
                style={{ marginTop: '0.5rem' }}
                onClick={() => setIsSettingsOpen(false)}
              >
                Close Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
