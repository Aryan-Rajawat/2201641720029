import React, { useState, useEffect } from 'react';

// Logging Middleware Component
const LoggingMiddleware = {
  log: (level, message, data = {}) => {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level,
      message,
      data,
      userAgent: navigator.userAgent,
      url: window.location.href
    };
    
    // Store in memory (since localStorage is not allowed)
    if (!window.appLogs) window.appLogs = [];
    window.appLogs.push(logEntry);
    
    // Also console log for development
    console[level.toLowerCase()](
      `[${timestamp}] ${level}: ${message}`,
      data
    );
  }
};

// Utility functions for URL shortening
const generateShortCode = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

const validateURL = (url) => {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
};

const validateShortcode = (code) => {
  return /^[A-Za-z0-9]{3,10}$/.test(code);
};

// Main App Component
function App() {
  const [currentView, setCurrentView] = useState('shortener'); // 'shortener' or 'stats'
  const [urls, setUrls] = useState([]);
  const [statistics, setStatistics] = useState({});
  const [redirectCode, setRedirectCode] = useState(null);

  useEffect(() => {
    LoggingMiddleware.log('INFO', 'Application initialized');
    
    // Simulate URL routing by checking window location
    const checkForRedirect = () => {
      const path = window.location.pathname;
      const shortCode = path.substring(1);
      if (shortCode && shortCode !== 'stats' && currentView === 'shortener') {
        handleRedirect(shortCode);
      }
    };
    
    checkForRedirect();
  }, []);

  const addUrl = (urlData) => {
    setUrls(prev => [...prev, urlData]);
    LoggingMiddleware.log('INFO', 'URL shortened', { shortCode: urlData.shortCode });
  };

  const trackClick = (shortCode, clickData) => {
    setStatistics(prev => ({
      ...prev,
      [shortCode]: {
        ...prev[shortCode],
        clicks: (prev[shortCode]?.clicks || 0) + 1,
        clickHistory: [...(prev[shortCode]?.clickHistory || []), clickData]
      }
    }));
    LoggingMiddleware.log('INFO', 'URL click tracked', { shortCode, clickData });
  };

  const handleRedirect = (shortCode) => {
    const url = urls.find(u => u.shortCode === shortCode);
    
    if (!url) {
      LoggingMiddleware.log('WARN', 'Short code not found', { shortCode });
      alert('Short URL not found');
      return;
    }

    const isExpired = new Date() > new Date(url.expiryDate);
    if (isExpired) {
      LoggingMiddleware.log('WARN', 'Attempting to access expired URL', { shortCode });
      alert('This short URL has expired');
      return;
    }

    // Track the click
    const clickData = {
      timestamp: new Date().toISOString(),
      source: document.referrer || 'Direct',
      location: 'Unknown',
      userAgent: navigator.userAgent
    };

    trackClick(shortCode, clickData);
    
    LoggingMiddleware.log('INFO', 'Redirecting user', { shortCode, originalUrl: url.originalUrl });
    window.open(url.originalUrl, '_blank');
  };

  if (currentView === 'stats') {
    return <StatisticsPage urls={urls} statistics={statistics} onBack={() => setCurrentView('shortener')} />;
  }

  return <URLShortenerPage urls={urls} onAddUrl={addUrl} onViewStats={() => setCurrentView('stats')} onRedirect={handleRedirect} />;
}

// URL Shortener Page Component
function URLShortenerPage({ urls, onAddUrl, onViewStats, onRedirect }) {
  const [formData, setFormData] = useState([
    { url: '', validity: 30, shortCode: '', error: '' }
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const addFormEntry = () => {
    if (formData.length < 5) {
      setFormData(prev => [...prev, { url: '', validity: 30, shortCode: '', error: '' }]);
    }
  };

  const removeFormEntry = (index) => {
    if (formData.length > 1) {
      setFormData(prev => prev.filter((_, i) => i !== index));
    }
  };

  const updateFormEntry = (index, field, value) => {
    setFormData(prev => prev.map((item, i) => 
      i === index ? { ...item, [field]: value, error: '' } : item
    ));
  };

  const validateForm = () => {
    let isValid = true;
    const updatedFormData = formData.map(item => {
      let error = '';
      
      if (!item.url.trim()) {
        error = 'URL is required';
        isValid = false;
      } else if (!validateURL(item.url)) {
        error = 'Please enter a valid URL';
        isValid = false;
      } else if (item.validity < 1) {
        error = 'Validity must be at least 1 minute';
        isValid = false;
      } else if (item.shortCode && !validateShortcode(item.shortCode)) {
        error = 'Short code must be 3-10 alphanumeric characters';
        isValid = false;
      } else if (item.shortCode && urls.some(u => u.shortCode === item.shortCode)) {
        error = 'Short code already exists';
        isValid = false;
      }
      
      return { ...item, error };
    });
    
    setFormData(updatedFormData);
    return isValid;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) {
      LoggingMiddleware.log('WARN', 'Form validation failed');
      return;
    }
    
    setIsSubmitting(true);
    LoggingMiddleware.log('INFO', 'URL shortening process started');
    
    try {
      const newUrls = formData.map(item => {
        let shortCode = item.shortCode || generateShortCode();
        // Ensure uniqueness
        while (urls.some(u => u.shortCode === shortCode)) {
          shortCode = generateShortCode();
        }
        
        const expiryDate = new Date();
        expiryDate.setMinutes(expiryDate.getMinutes() + item.validity);
        
        return {
          id: Date.now() + Math.random(),
          originalUrl: item.url,
          shortCode,
          shortUrl: `http://localhost:3000/${shortCode}`,
          validity: item.validity,
          createdAt: new Date(),
          expiryDate,
          isExpired: false
        };
      });
      
      newUrls.forEach(url => onAddUrl(url));
      
      // Reset form
      setFormData([{ url: '', validity: 30, shortCode: '', error: '' }]);
      
      LoggingMiddleware.log('INFO', 'URLs successfully shortened', { count: newUrls.length });
    } catch (error) {
      LoggingMiddleware.log('ERROR', 'URL shortening failed', { error: error.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-8">
      <div className="container mx-auto px-4">
        <div className="max-w-4xl mx-auto">
          <div className="bg-white rounded-lg shadow-xl p-8 mb-8">
            <div className="flex justify-between items-center mb-8">
              <h1 className="text-4xl font-bold text-gray-800 bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                URL Shortener
              </h1>
              <button
                onClick={onViewStats}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all duration-200 shadow-md hover:shadow-lg"
              >
                View Statistics
              </button>
            </div>

            <div className="space-y-6">
              {formData.map((item, index) => (
                <div key={index} className="border border-gray-200 rounded-xl p-6 bg-gray-50">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-xl font-semibold text-gray-700">URL {index + 1}</h3>
                    {formData.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeFormEntry(index)}
                        className="text-red-500 hover:text-red-700 px-3 py-1 rounded-md hover:bg-red-50 transition-colors"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Original URL *
                      </label>
                      <input
                        type="url"
                        value={item.url}
                        onChange={(e) => updateFormEntry(index, 'url', e.target.value)}
                        placeholder="https://example.com"
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        required
                      />
                      {item.error && <p className="text-red-500 text-sm mt-2">{item.error}</p>}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Validity (minutes)
                      </label>
                      <input
                        type="number"
                        value={item.validity}
                        onChange={(e) => updateFormEntry(index, 'validity', parseInt(e.target.value) || 30)}
                        min="1"
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div className="mt-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Custom Short Code (optional)
                    </label>
                    <input
                      type="text"
                      value={item.shortCode}
                      onChange={(e) => updateFormEntry(index, 'shortCode', e.target.value)}
                      placeholder="e.g., mylink123"
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <p className="text-gray-500 text-sm mt-2">
                      3-10 alphanumeric characters. Leave empty for auto-generation.
                    </p>
                  </div>
                </div>
              ))}

              <div className="flex justify-between items-center">
                <button
                  type="button"
                  onClick={addFormEntry}
                  disabled={formData.length >= 5}
                  className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-all duration-200 shadow-md hover:shadow-lg"
                >
                  Add Another URL ({formData.length}/5)
                </button>

                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-all duration-200 shadow-md hover:shadow-lg font-semibold"
                >
                  {isSubmitting ? 'Processing...' : 'Shorten URLs'}
                </button>
              </div>
            </div>
          </div>

          {/* Results Display */}
          {urls.length > 0 && (
            <div className="bg-white rounded-lg shadow-xl p-8">
              <h2 className="text-3xl font-bold text-gray-800 mb-6">Shortened URLs</h2>
              <div className="space-y-6">
                {urls.map((url) => {
                  const isExpired = new Date() > new Date(url.expiryDate);
                  return (
                    <div key={url.id} className={`border rounded-xl p-6 transition-all duration-200 ${isExpired ? 'border-red-200 bg-red-50' : 'border-gray-200 hover:shadow-md'}`}>
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <p className="text-sm font-medium text-gray-600 mb-2">Original URL:</p>
                          <p className="text-blue-600 break-all mb-4 text-lg">{url.originalUrl}</p>
                          
                          <p className="text-sm font-medium text-gray-600 mb-2">Short URL:</p>
                          <div className="flex items-center space-x-3 mb-4">
                            <p className="text-green-600 font-semibold text-lg">{url.shortUrl}</p>
                            <button
                              onClick={() => onRedirect(url.shortCode)}
                              disabled={isExpired}
                              className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-not-allowed transition-colors text-sm"
                            >
                              Test Link
                            </button>
                            <button
                              onClick={() => navigator.clipboard.writeText(url.shortUrl)}
                              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors text-sm"
                            >
                              Copy
                            </button>
                          </div>
                          
                          <div className="text-sm text-gray-500 space-y-1">
                            <p><strong>Created:</strong> {url.createdAt.toLocaleString()}</p>
                            <p><strong>Expires:</strong> {new Date(url.expiryDate).toLocaleString()}</p>
                            <p><strong>Validity:</strong> {url.validity} minutes</p>
                            {isExpired && <span className="inline-block px-2 py-1 bg-red-100 text-red-800 rounded-full text-xs font-medium">EXPIRED</span>}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Statistics Page Component
function StatisticsPage({ urls, statistics, onBack }) {
  const getClickStats = (shortCode) => {
    return statistics[shortCode] || { clicks: 0, clickHistory: [] };
  };

  const totalClicks = Object.values(statistics).reduce((sum, stat) => sum + stat.clicks, 0);
  const activeUrls = urls.filter(url => new Date() <= new Date(url.expiryDate)).length;
  const expiredUrls = urls.length - activeUrls;

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 to-blue-100 py-8">
      <div className="container mx-auto px-4">
        <div className="max-w-6xl mx-auto">
          <div className="bg-white rounded-lg shadow-xl p-8">
            <div className="flex justify-between items-center mb-8">
              <h1 className="text-4xl font-bold text-gray-800 bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
                URL Statistics
              </h1>
              <button
                onClick={onBack}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all duration-200 shadow-md hover:shadow-lg"
              >
                Back to Shortener
              </button>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
              <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-xl p-6">
                <h3 className="text-sm font-medium opacity-80">Total URLs</h3>
                <p className="text-3xl font-bold">{urls.length}</p>
              </div>
              <div className="bg-gradient-to-r from-green-500 to-green-600 text-white rounded-xl p-6">
                <h3 className="text-sm font-medium opacity-80">Active URLs</h3>
                <p className="text-3xl font-bold">{activeUrls}</p>
              </div>
              <div className="bg-gradient-to-r from-red-500 to-red-600 text-white rounded-xl p-6">
                <h3 className="text-sm font-medium opacity-80">Expired URLs</h3>
                <p className="text-3xl font-bold">{expiredUrls}</p>
              </div>
              <div className="bg-gradient-to-r from-purple-500 to-purple-600 text-white rounded-xl p-6">
                <h3 className="text-sm font-medium opacity-80">Total Clicks</h3>
                <p className="text-3xl font-bold">{totalClicks}</p>
              </div>
            </div>

            {urls.length === 0 ? (
              <div className="text-center py-16">
                <div className="text-6xl mb-4">📊</div>
                <p className="text-gray-500 text-xl">No URLs have been shortened yet.</p>
              </div>
            ) : (
              <div className="space-y-6">
                {urls.map((url) => {
                  const stats = getClickStats(url.shortCode);
                  const isExpired = new Date() > new Date(url.expiryDate);
                  
                  return (
                    <div key={url.id} className={`border rounded-xl p-6 transition-all duration-200 ${isExpired ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-white hover:shadow-md'}`}>
                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                        <div>
                          <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                            <span className="w-3 h-3 rounded-full bg-blue-500 mr-3"></span>
                            URL Information
                          </h3>
                          <div className="space-y-3">
                            <div>
                              <p className="text-sm font-medium text-gray-600">Short Code:</p>
                              <p className="text-lg font-mono bg-gray-100 px-3 py-1 rounded-md inline-block">{url.shortCode}</p>
                            </div>
                            <div>
                              <p className="text-sm font-medium text-gray-600">Original URL:</p>
                              <p className="text-blue-600 break-all">{url.originalUrl}</p>
                            </div>
                            <div>
                              <p className="text-sm font-medium text-gray-600">Short URL:</p>
                              <p className="text-green-600 font-medium">{url.shortUrl}</p>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <p className="text-sm font-medium text-gray-600">Created:</p>
                                <p className="text-sm">{url.createdAt.toLocaleString()}</p>
                              </div>
                              <div>
                                <p className="text-sm font-medium text-gray-600">Expires:</p>
                                <p className="text-sm">{new Date(url.expiryDate).toLocaleString()}</p>
                              </div>
                            </div>
                            <div>
                              <p className="text-sm font-medium text-gray-600">Status:</p>
                              <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${isExpired ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
                                {isExpired ? 'Expired' : 'Active'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div>
                          <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                            <span className="w-3 h-3 rounded-full bg-purple-500 mr-3"></span>
                            Click Analytics
                          </h3>
                          <div className="space-y-4">
                            <div className="bg-gradient-to-r from-purple-100 to-blue-100 p-4 rounded-lg">
                              <p className="text-sm font-medium text-gray-600">Total Clicks</p>
                              <p className="text-3xl font-bold text-purple-700">{stats.clicks}</p>
                            </div>
                            
                            {stats.clickHistory.length > 0 && (
                              <div>
                                <h4 className="font-semibold text-gray-700 mb-3">Recent Click Activity:</h4>
                                <div className="max-h-48 overflow-y-auto space-y-2">
                                  {stats.clickHistory.slice(-5).reverse().map((click, index) => (
                                    <div key={index} className="bg-gray-50 p-3 rounded-lg border text-sm">
                                      <div className="grid grid-cols-2 gap-2">
                                        <div>
                                          <p className="font-medium text-gray-600">Timestamp:</p>
                                          <p>{new Date(click.timestamp).toLocaleString()}</p>
                                        </div>
                                        <div>
                                          <p className="font-medium text-gray-600">Source:</p>
                                          <p>{click.source}</p>
                                        </div>
                                      </div>
                                      <div className="mt-2">
                                        <p className="font-medium text-gray-600">Location:</p>
                                        <p>{click.location}</p>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {stats.clickHistory.length === 0 && (
                              <div className="text-center py-8 text-gray-500">
                                <div className="text-4xl mb-2">📊</div>
                                <p>No clicks recorded yet</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;