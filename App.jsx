import React, { useState, useEffect } from 'react';

// --- PREDEFINED AIRPORTS ---
const AIRPORTS = [
  { name: "Custom / Manual", lat: "", lon: "" },
  { name: "Amsterdam (AMS)", lat: 52.3105, lon: 4.7683 },
  { name: "Beijing Capital (PEK)", lat: 40.0799, lon: 116.6031 },
  { name: "Brussels (BRU)", lat: 50.9014, lon: 4.4844 },
  { name: "Dubai (DXB)", lat: 25.2532, lon: 55.3657 },
  { name: "Frankfurt (FRA)", lat: 50.0333, lon: 8.5705 },
  { name: "Hong Kong (HKG)", lat: 22.3080, lon: 113.9185 },
  { name: "London Heathrow (LHR)", lat: 51.4700, lon: -0.4543 },
  { name: "Los Angeles (LAX)", lat: 33.9416, lon: -118.4085 },
  { name: "Madrid (MAD)", lat: 40.4719, lon: -3.5626 },
  { name: "New York (JFK)", lat: 40.6413, lon: -73.7781 },
  { name: "Paris CDG (CDG)", lat: 49.0097, lon: 2.5479 },
  { name: "Singapore (SIN)", lat: 1.3644, lon: 103.9915 }
];

// --- MATH HELPERS ---
const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const calculateBearing = (lat1, lon1, lat2, lon2) => {
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const lat1Rad = (lat1 * Math.PI) / 180;
  const lat2Rad = (lat2 * Math.PI) / 180;

  const y = Math.sin(dLon) * Math.cos(lat2Rad);
  const x =
    Math.cos(lat1Rad) * Math.sin(lat2Rad) -
    Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);

  let brng = Math.atan2(y, x);
  brng = (brng * 180) / Math.PI;
  return (brng + 360) % 360;
};

const App = () => {
  const [config, setConfig] = useState({
    lat: 51.3400,
    lon: -0.73,
    range: 20,
  });

  const [inputs, setInputs] = useState({
    lat: 51.3400,
    lon: -0.73,
    range: 20,
  });

  const [aircraft, setAircraft] = useState([]);
  const [error, setError] = useState(null);
  const [showSettings, setShowSettings] = useState(false);

  const [showDirections, setShowDirections] = useState(true);
  const [showRangeText, setShowRangeText] = useState(true);
  
  const [viewMode, setViewMode] = useState('radar');
  
  // NEW: State to track which aircraft is highlighted
  const [selectedId, setSelectedId] = useState(null);

  const maxRangeKm = config.range * 1.852;

  const handleAirportSelect = (e) => {
    const selectedName = e.target.value;
    if (selectedName === "Custom / Manual") return; 

    const airport = AIRPORTS.find(a => a.name === selectedName);
    if (airport) {
      setInputs({
        ...inputs,
        lat: airport.lat,
        lon: airport.lon
      });
    }
  };

  const handleUpdate = (e) => {
    e.preventDefault();
    setConfig({
      lat: parseFloat(inputs.lat),
      lon: parseFloat(inputs.lon),
      range: parseFloat(inputs.range),
    });
    setAircraft([]);
    setSelectedId(null); // Clear selection on area change
    setShowSettings(false); 
  };

  // Select a plane and auto-switch to radar
  const handlePlaneSelect = (id) => {
    // If clicking the same row, unselect it. Otherwise, select it.
    if (selectedId === id) {
      setSelectedId(null);
    } else {
      setSelectedId(id);
      setViewMode('radar'); // Jump to map to see the highlighted blip
    }
  };

  useEffect(() => {
    const fetchLiveAircraft = async () => {
      try {
        const response = await fetch(
          `/api/v2/lat/${config.lat}/lon/${config.lon}/dist/${config.range}`
        );
        
        if (!response.ok) throw new Error('Failed to fetch data');
        
        const data = await response.json();
        
        if (!data.ac) {
          setAircraft([]);
          return;
        }

        const livePlanes = data.ac
          .map((plane) => {
            if (!plane.lat || !plane.lon) return null;

            const distanceKm = calculateDistance(config.lat, config.lon, plane.lat, plane.lon);
            const angle = calculateBearing(config.lat, config.lon, plane.lat, plane.lon);
            const distancePercent = (distanceKm / maxRangeKm) * 50;

            let altFeet = 0;
            if (typeof plane.alt_baro === 'number') {
              altFeet = plane.alt_baro;
            } else if (typeof plane.alt_geom === 'number') {
              altFeet = plane.alt_geom;
            }

            return {
              id: plane.hex,
              callsign: plane.flight ? plane.flight.trim() : plane.hex,
              altitude: Math.floor(altFeet / 100),
              distance: distancePercent,
              angle: angle,
              distanceKm: distanceKm,
              type: plane.t || 'UNK',
              speed: plane.gs ? Math.round(plane.gs) : '---',
              // NEW DATA FIELDS
              heading: plane.track ? Math.round(plane.track) : '---',
              vRate: plane.baro_rate || 0,
              squawk: plane.squawk || '----'
            };
          })
          .filter((plane) => plane !== null && plane.distanceKm <= maxRangeKm);

        livePlanes.sort((a, b) => a.distanceKm - b.distanceKm);

        setAircraft(livePlanes);
        setError(null);
      } catch (err) {
        console.error("API Fetch Error:", err);
        setError("Unable to reach ADSB.lol API...");
      }
    };

    fetchLiveAircraft();
    const interval = setInterval(fetchLiveAircraft, 15000); 

    return () => clearInterval(interval);
  }, [config, maxRangeKm]);

  return (
    <div style={styles.container}>
      <style>
        {`
          @keyframes radar-sweep {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          @keyframes blip-pulse {
            0% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.6; transform: scale(1.2); }
            100% { opacity: 1; transform: scale(1); }
          }
          ::-webkit-scrollbar {
            width: 8px;
          }
          ::-webkit-scrollbar-track {
            background: #050a05; 
          }
          ::-webkit-scrollbar-thumb {
            background: #00ff0040; 
            border-radius: 4px;
          }
          ::-webkit-scrollbar-thumb:hover {
            background: #00ff0080; 
          }
          /* Added hover effect for table rows */
          .clickable-row:hover {
            background-color: #00ff0020;
          }
        `}
      </style>

      {/* LEFT SIDE: Settings Panel */}
      {!showSettings ? (
        <button 
          onClick={() => setShowSettings(true)} 
          style={styles.openButton}
        >
          ⚙️ SETTINGS
        </button>
      ) : (
        <form style={styles.controlPanel} onSubmit={handleUpdate}>
          <div style={styles.panelHeader}>
            <div style={styles.panelTitle}>RADAR SETTINGS</div>
            <button 
              type="button" 
              onClick={() => setShowSettings(false)} 
              style={styles.closeButton}
            >
              ✕
            </button>
          </div>

          <div style={styles.dropdownGroup}>
            <label style={{ fontSize: '12px' }}>Quick Select:</label>
            <select onChange={handleAirportSelect} style={styles.select}>
              {AIRPORTS.map((airport) => (
                <option key={airport.name} value={airport.name}>
                  {airport.name}
                </option>
              ))}
            </select>
          </div>

          <div style={styles.inputGroup}>
            <label>Lat:</label>
            <input 
              type="number" 
              step="0.0001"
              value={inputs.lat} 
              onChange={(e) => setInputs({...inputs, lat: e.target.value})}
              style={styles.input}
            />
          </div>
          <div style={styles.inputGroup}>
            <label>Lon:</label>
            <input 
              type="number" 
              step="0.0001"
              value={inputs.lon} 
              onChange={(e) => setInputs({...inputs, lon: e.target.value})}
              style={styles.input}
            />
          </div>
          <div style={styles.inputGroup}>
            <label>Range (NM):</label>
            <input 
              type="number" 
              value={inputs.range} 
              onChange={(e) => setInputs({...inputs, range: e.target.value})}
              style={styles.input}
            />
          </div>

          <div style={{ borderTop: '1px solid #00ff0040', paddingTop: '8px', marginTop: '4px' }}>
            <div style={styles.toggleGroup}>
              <label style={styles.toggleLabel}>Show N/S/E/W</label>
              <input 
                type="checkbox" 
                checked={showDirections} 
                onChange={(e) => setShowDirections(e.target.checked)}
                style={styles.checkbox}
              />
            </div>
            <div style={styles.toggleGroup}>
              <label style={styles.toggleLabel}>Show Range</label>
              <input 
                type="checkbox" 
                checked={showRangeText} 
                onChange={(e) => setShowRangeText(e.target.checked)}
                style={styles.checkbox}
              />
            </div>
          </div>

          <button type="submit" style={styles.button}>UPDATE MAP</button>
        </form>
      )}

      {/* RIGHT SIDE: View Slider Toggle */}
      <div style={styles.viewSlider}>
        <div 
          style={{...styles.sliderOption, ...(viewMode === 'radar' ? styles.sliderActive : styles.sliderInactive)}}
          onClick={() => setViewMode('radar')}
        >
          RADAR
        </div>
        <div 
          style={{...styles.sliderOption, ...(viewMode === 'table' ? styles.sliderActive : styles.sliderInactive)}}
          onClick={() => setViewMode('table')}
        >
          TABLE
        </div>
      </div>

      {error && <div style={styles.errorBanner}>{error}</div>}

      {/* RADAR VIEW */}
      {viewMode === 'radar' ? (
        <div style={styles.radarWrapper}>
          <div style={styles.radarCircle}>
            
            <div style={{...styles.ring, width: '75%', height: '75%'}}></div>
            <div style={{...styles.ring, width: '50%', height: '50%'}}></div>
            <div style={{...styles.ring, width: '25%', height: '25%'}}></div>
            
            <div style={styles.horizontalLine}></div>
            <div style={styles.verticalLine}></div>

            {showDirections && (
              <>
                <div style={{...styles.directionText, top: '4px', left: '50%', transform: 'translateX(-50%)'}}>N</div>
                <div style={{...styles.directionText, bottom: '4px', left: '50%', transform: 'translateX(-50%)'}}>S</div>
                <div style={{...styles.directionText, right: '8px', top: '50%', transform: 'translateY(-50%)'}}>E</div>
                <div style={{...styles.directionText, left: '8px', top: '50%', transform: 'translateY(-50%)'}}>W</div>
              </>
            )}

            {showRangeText && (
              <div style={styles.rangeText}>
                {config.range} NM
              </div>
            )}

            <div style={styles.sweep}></div>

            {/* AIRCRAFT DOTS */}
            {aircraft.map((plane) => {
              const adjustedAngle = plane.angle - 90;
              const top = 50 + plane.distance * Math.sin((adjustedAngle * Math.PI) / 180);
              const left = 50 + plane.distance * Math.cos((adjustedAngle * Math.PI) / 180);
              
              // Conditional styling for highlighted aircraft
              const isSelected = plane.id === selectedId;
              const dotColor = isSelected ? '#ffff00' : '#00ff00';
              const textColor = isSelected ? '#ffff00' : '#00ff00';
              const textShadow = isSelected ? '0 0 4px #000, 0 0 8px #ffff00' : '0 0 2px #000';

              return (
                <div
                  key={plane.id}
                  // You can also click the blip on the radar directly!
                  onClick={() => handlePlaneSelect(plane.id)}
                  style={{
                    ...styles.blipContainer,
                    top: `${top}%`,
                    left: `${left}%`,
                    zIndex: isSelected ? 50 : 10, // Bring selected plane to top layer
                    pointerEvents: 'auto', // allow clicking the radar blips
                    cursor: 'pointer'
                  }}
                >
                  <div style={{
                    ...styles.blipDot,
                    backgroundColor: dotColor,
                    boxShadow: `0 0 8px ${dotColor}`,
                    width: isSelected ? '8px' : '6px',
                    height: isSelected ? '8px' : '6px',
                  }}></div>
                  <div style={{
                    ...styles.blipData,
                    color: textColor,
                    textShadow: textShadow,
                    fontWeight: isSelected ? 'bold' : 'normal',
                  }}>
                    <div>{plane.callsign}</div>
                    <div>FL{plane.altitude}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* TABLE VIEW */
        <div style={styles.tableContainer}>
          <h2 style={styles.tableHeader}>AIRCRAFT DATA ({aircraft.length} Targets)</h2>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>FLIGHT</th>
                <th style={styles.th}>TYPE</th>
                <th style={styles.th}>ALTITUDE</th>
                <th style={styles.th}>SPEED</th>
                <th style={styles.th}>HEADING</th>
                <th style={styles.th}>V. RATE</th>
                <th style={styles.th}>SQUAWK</th>
                <th style={styles.th}>DIST.</th>
              </tr>
            </thead>
            <tbody>
              {aircraft.length === 0 ? (
                <tr>
                  <td colSpan="8" style={{...styles.td, textAlign: 'center', paddingTop: '20px'}}>No aircraft detected in range.</td>
                </tr>
              ) : (
                aircraft.map((plane) => (
                  <tr 
                    key={plane.id} 
                    className="clickable-row"
                    onClick={() => handlePlaneSelect(plane.id)}
                    style={{
                      cursor: 'pointer',
                      transition: 'background-color 0.2s',
                      backgroundColor: plane.id === selectedId ? 'rgba(255, 255, 0, 0.2)' : 'transparent',
                    }}
                  >
                    <td style={{...styles.td, fontWeight: 'bold'}}>{plane.callsign}</td>
                    <td style={styles.td}>{plane.type}</td>
                    <td style={styles.td}>FL{plane.altitude}</td>
                    <td style={styles.td}>{plane.speed} KT</td>
                    <td style={styles.td}>{plane.heading}°</td>
                    <td style={{...styles.td, color: plane.vRate > 0 ? '#00ff00' : plane.vRate < 0 ? '#ff4444' : '#00ff00'}}>
                      {plane.vRate > 0 ? `+${plane.vRate}` : plane.vRate} fpm
                    </td>
                    <td style={styles.td}>{plane.squawk}</td>
                    <td style={styles.td}>{plane.distanceKm.toFixed(1)} KM</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <div style={styles.tableFootnote}>
            Tip: Click a row to locate the aircraft on the radar scope.
          </div>
        </div>
      )}
    </div>
  );
};

// Inline CSS Styles mapped below
const styles = {
  container: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    height: '100vh',
    backgroundColor: '#050a05',
    fontFamily: 'monospace',
    color: '#00ff00',
    overflow: 'hidden',
    position: 'relative',
  },
  viewSlider: {
    position: 'absolute',
    top: '20px',
    right: '20px',
    display: 'flex',
    backgroundColor: 'rgba(0, 20, 0, 0.8)',
    border: '1px solid #00ff0060',
    borderRadius: '20px',
    overflow: 'hidden',
    zIndex: 20,
    boxShadow: '0 2px 4px rgba(0,0,0,0.5)',
  },
  sliderOption: {
    padding: '8px 16px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 'bold',
    transition: 'all 0.3s ease',
  },
  sliderActive: {
    backgroundColor: '#00ff0040',
    color: '#00ff00',
  },
  sliderInactive: {
    backgroundColor: 'transparent',
    color: '#00ff0060',
  },
  tableContainer: {
    width: '90%',
    maxWidth: '1000px',
    maxHeight: '75vh',
    overflowY: 'auto',
    backgroundColor: 'rgba(0, 20, 0, 0.8)',
    border: '1px solid #00ff0060',
    borderRadius: '8px',
    padding: '20px',
    zIndex: 10,
    boxShadow: '0 0 20px #00ff0020',
  },
  tableHeader: {
    marginTop: '0',
    borderBottom: '1px solid #00ff0060',
    paddingBottom: '10px',
    letterSpacing: '2px',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
  },
  th: {
    borderBottom: '2px solid #00ff0060',
    paddingBottom: '10px',
    color: '#00ff00',
    fontSize: '14px',
  },
  td: {
    borderBottom: '1px solid #00ff0020',
    padding: '12px 0',
    color: '#00ff00',
    fontSize: '14px',
  },
  tableFootnote: {
    marginTop: '20px',
    fontSize: '11px',
    color: '#00ff0060',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  openButton: {
    position: 'absolute',
    top: '20px',
    left: '20px',
    backgroundColor: 'rgba(0, 20, 0, 0.8)',
    border: '1px solid #00ff0060',
    color: '#00ff00',
    padding: '8px 12px',
    borderRadius: '4px',
    cursor: 'pointer',
    fontFamily: 'monospace',
    fontWeight: 'bold',
    zIndex: 20,
    boxShadow: '0 2px 4px rgba(0,0,0,0.5)',
  },
  panelHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid #00ff0040',
    paddingBottom: '8px',
    marginBottom: '4px',
  },
  closeButton: {
    backgroundColor: 'transparent',
    border: 'none',
    color: '#00ff00',
    fontSize: '16px',
    cursor: 'pointer',
    padding: '0 4px',
  },
  controlPanel: {
    position: 'absolute',
    top: '20px',
    left: '20px',
    backgroundColor: 'rgba(0, 20, 0, 0.8)',
    border: '1px solid #00ff0060',
    padding: '15px',
    borderRadius: '8px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    zIndex: 20,
    boxShadow: '0 4px 6px rgba(0,0,0,0.5)',
    minWidth: '220px', 
  },
  panelTitle: {
    fontWeight: 'bold',
  },
  dropdownGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    marginBottom: '4px',
  },
  select: {
    backgroundColor: '#050a05',
    border: '1px solid #00ff0040',
    color: '#00ff00',
    padding: '6px',
    fontFamily: 'monospace',
    outline: 'none',
    width: '100%',
    cursor: 'pointer',
  },
  inputGroup: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '10px',
  },
  input: {
    backgroundColor: '#050a05',
    border: '1px solid #00ff0040',
    color: '#00ff00',
    padding: '4px 8px',
    width: '90px',
    fontFamily: 'monospace',
    outline: 'none',
  },
  toggleGroup: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '4px 0',
  },
  toggleLabel: {
    fontSize: '12px',
    color: '#00ff00',
  },
  checkbox: {
    cursor: 'pointer',
    accentColor: '#00ff00', 
    width: '16px',
    height: '16px',
  },
  button: {
    backgroundColor: '#00ff0020',
    border: '1px solid #00ff00',
    color: '#00ff00',
    padding: '8px',
    cursor: 'pointer',
    fontFamily: 'monospace',
    fontWeight: 'bold',
    marginTop: '5px',
    transition: 'background-color 0.2s',
  },
  errorBanner: {
    position: 'absolute',
    top: '20px',
    left: '50%',
    transform: 'translateX(-50%)',
    color: '#ff4444',
    background: '#220000',
    padding: '8px 16px',
    borderRadius: '4px',
    border: '1px solid #ff4444',
    zIndex: 30,
  },
  radarWrapper: {
    position: 'relative',
    width: '80vmin',
    height: '80vmin',
    maxWidth: '600px',
    maxHeight: '600px',
    backgroundColor: '#0a1a0a',
    borderRadius: '50%',
    boxShadow: '0 0 20px #00ff0040, inset 0 0 40px #00ff0020',
    border: '2px solid #00ff0060',
  },
  radarCircle: {
    position: 'relative',
    width: '100%',
    height: '100%',
    borderRadius: '50%',
    overflow: 'hidden',
  },
  ring: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    border: '1px solid #00ff0040',
    borderRadius: '50%',
  },
  horizontalLine: {
    position: 'absolute',
    top: '50%',
    left: '0',
    width: '100%',
    height: '1px',
    backgroundColor: '#00ff0040',
  },
  verticalLine: {
    position: 'absolute',
    top: '0',
    left: '50%',
    width: '1px',
    height: '100%',
    backgroundColor: '#00ff0040',
  },
  directionText: {
    position: 'absolute',
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: '14px',
    zIndex: 5,
    pointerEvents: 'none',
    textShadow: '0 0 4px #000',
  },
  rangeText: {
    position: 'absolute',
    top: '50%',
    right: '25px', 
    transform: 'translateY(-100%)', 
    color: '#ffffff',
    fontSize: '12px',
    fontWeight: 'bold',
    zIndex: 5,
    pointerEvents: 'none',
    textShadow: '0 0 4px #000',
  },
  sweep: {
    position: 'absolute',
    top: '0',
    left: '0',
    width: '100%',
    height: '100%',
    borderRadius: '50%',
    background: 'conic-gradient(from 0deg, transparent 0%, transparent 270deg, rgba(0, 255, 0, 0.1) 340deg, rgba(0, 255, 0, 0.8) 360deg)',
    animation: 'radar-sweep 4s linear infinite',
    transformOrigin: 'center center',
  },
  blipContainer: {
    position: 'absolute',
    transform: 'translate(-50%, -50%)',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    transition: 'top 1s linear, left 1s linear',
  },
  blipDot: {
    borderRadius: '50%',
    animation: 'blip-pulse 1.5s infinite ease-in-out',
  },
  blipData: {
    fontSize: '10px',
    lineHeight: '1.2',
    background: 'rgba(0, 20, 0, 0.6)',
    padding: '2px 4px',
    borderRadius: '2px',
  }
};

export default App;