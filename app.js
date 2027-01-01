// Global variables
let camera;
let hands;
let videoElement;
let canvasElement;
let canvasCtx;
let debugInfo;
let startButton;
let stopButton;
let instrumentSelect;
let scaleSelect;
let statusMessage;
let isRunning = false;

// Music variables
let synth;
let synthReady = false; // False while an instrument's samples are loading
let isPlaying = false;
let lastNoteTime = 0;
let currentNotes = [];
let lastFingerPositions = null;
let bassReleaseTimer = null;

// Notes for different scales
const scales = {
    cMajor: ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'],
    gMajor: ['G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F#4', 'G4'],
    fMajor: ['F3', 'G3', 'A3', 'Bb3', 'C4', 'D4', 'E4', 'F4'],
    dMinor: ['D3', 'E3', 'F3', 'G3', 'A3', 'Bb3', 'C4', 'D4'],
    aMinor: ['A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4'],
    cPentatonic: ['C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5']
};

// Current scale
let currentScale = scales.cMajor;

// Instrument configurations
const instruments = {
    piano: {
        needsLoading: true,
        create: (onload, onerror) => new Tone.Sampler({
            urls: {
                C4: "C4.mp3",
                "D#4": "Ds4.mp3",
                "F#4": "Fs4.mp3",
                A4: "A4.mp3",
            },
            baseUrl: "https://tonejs.github.io/audio/salamander/",
            onload,
            onerror,
        }).toDestination(),
    },
    synth: {
        create: () => new Tone.PolySynth(Tone.Synth).toDestination(),
    },
    marimba: {
        // Use a synthesizer with marimba-like settings instead of samples
        create: () => new Tone.PolySynth(Tone.FMSynth, {
            harmonicity: 3.01,
            modulationIndex: 14,
            oscillator: {
                type: "triangle"
            },
            envelope: {
                attack: 0.002,
                decay: 0.5,
                sustain: 0.1,
                release: 1.2
            },
            modulation: {
                type: "square"
            },
            modulationEnvelope: {
                attack: 0.01,
                decay: 0.1,
                sustain: 0.4,
                release: 0.5
            }
        }).toDestination()
    },
    guitar: {
        // Use a synthesizer with guitar-like settings instead of samples
        create: () => new Tone.PolySynth(Tone.AMSynth, {
            harmonicity: 2.5,
            oscillator: {
                type: "fatsawtooth"
            },
            envelope: {
                attack: 0.01,
                decay: 0.1,
                sustain: 0.3,
                release: 1.2
            },
            modulation: {
                type: "square"
            },
            modulationEnvelope: {
                attack: 0.5,
                decay: 0,
                sustain: 1,
                release: 0.5
            }
        }).toDestination()
    },
    bass: {
        // Use a synthesizer with bass-like settings instead of samples
        create: () => new Tone.MonoSynth({
            oscillator: {
                type: "fmsquare5",
                modulationType: "triangle",
                modulationIndex: 2,
                harmonicity: 0.501
            },
            filter: {
                Q: 1,
                type: "lowpass",
                rolloff: -24
            },
            envelope: {
                attack: 0.01,
                decay: 0.1,
                sustain: 0.4,
                release: 0.5
            },
            filterEnvelope: {
                attack: 0.01,
                decay: 0.1,
                sustain: 0.8,
                release: 0.5,
                baseFrequency: 50,
                octaves: 4.4
            }
        }).toDestination()
    }
};

// Initialize the app when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    initializeElements();
    setupEventListeners();
    initializeHandTracking();
});

// Initialize DOM elements
function initializeElements() {
    videoElement = document.getElementById('webcam');
    canvasElement = document.getElementById('output-canvas');
    canvasCtx = canvasElement.getContext('2d');
    debugInfo = document.getElementById('debug-info');
    startButton = document.getElementById('start-btn');
    stopButton = document.getElementById('stop-btn');
    instrumentSelect = document.getElementById('instrument-select');
    scaleSelect = document.getElementById('scale-select');
    statusMessage = document.getElementById('status');
}

// Set up event listeners
function setupEventListeners() {
    startButton.addEventListener('click', startCamera);
    stopButton.addEventListener('click', stopCamera);
    instrumentSelect.addEventListener('change', changeInstrument);
    scaleSelect.addEventListener('change', changeScale);

    // Browsers can restore a previous selection on reload, so sync with it
    changeScale();
}

// Initialize hand tracking with MediaPipe
function initializeHandTracking() {
    hands = new Hands({
        locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
        }
    });

    hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
    });

    hands.onResults(onHandResults);

    camera = new Camera(videoElement, {
        onFrame: async () => {
            await hands.send({ image: videoElement });
        },
        width: 640,
        height: 480
    });
}

// Start the camera
function startCamera() {
    // Start Tone.js audio context first
    Tone.start().then(() => {
        console.log('Audio context started');
        
        // Initialize the selected instrument
        changeInstrument();
        
        // Start the camera
        isRunning = true;
        camera.start()
            .then(() => {
                startButton.disabled = true;
                stopButton.disabled = false;
                console.log('Camera started');
            })
            .catch(error => {
                isRunning = false;
                console.error('Error starting camera:', error);
                alert('Error starting camera. Please make sure you have granted camera permissions.');
            });
    }).catch(error => {
        console.error('Could not start audio context:', error);
        alert('Error starting audio. Please try again by clicking the button.');
    });
}

// Stop the camera
function stopCamera() {
    isRunning = false;
    camera.stop();
    startButton.disabled = false;
    stopButton.disabled = true;
    
    releaseNotes();
    lastFingerPositions = null;
    
    // Clear the canvas
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    console.log('Camera stopped');
}

// Release any playing notes, for both polyphonic and monophonic synths
function releaseNotes() {
    clearTimeout(bassReleaseTimer);
    if (synth) {
        if (synth.releaseAll) {
            synth.releaseAll();
        } else {
            synth.triggerRelease();
        }
    }
    isPlaying = false;
    currentNotes = [];
}

// Change the scale
function changeScale() {
    releaseNotes();
    currentScale = scales[scaleSelect.value];
}

// Change the instrument
async function changeInstrument() {
    const selectedInstrument = instrumentSelect.value;
    const instrument = instruments[selectedInstrument];
    
    releaseNotes();
    
    // Dispose the old synth to free resources and prevent conflicts
    if (synth) {
        synth.dispose();
    }
    synth = null;
    synthReady = false;
    
    let newSynth = null;
    const loading = new Promise((resolve, reject) => {
        newSynth = instrument.create(resolve, reject);
        if (!instrument.needsLoading) resolve();
    });
    synth = newSynth;
    setStatus(instrument.needsLoading ? `Loading ${selectedInstrument} sounds…` : '');
    
    try {
        await loading;
        // Another instrument may have been picked while this one was loading
        if (synth !== newSynth) return;
        setStatus('');
    } catch (error) {
        if (synth !== newSynth) return;
        console.error(`Error creating instrument ${selectedInstrument}:`, error);
        if (newSynth) newSynth.dispose();
        synth = instruments.synth.create();
        setStatus(`Couldn't load the ${selectedInstrument} sounds, so the synth is playing instead.`);
    }
    
    synthReady = true;
    playTestNotes();
}

// Play a short sound so the user can hear the selected instrument
function playTestNotes() {
    if (Tone.context.state !== 'running') return;
    
    // Only polyphonic instruments have releaseAll
    if (synth.releaseAll) {
        synth.triggerAttackRelease(["C4", "E4", "G4"], "8n");
    } else {
        synth.triggerAttackRelease("C3", "8n");
    }
}

// Show a message under the controls
function setStatus(message) {
    statusMessage.textContent = message;
}

// Process hand tracking results
function onHandResults(results) {
    // A frame can still be in flight when the camera is stopped
    if (!isRunning) return;

    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

    // Draw the video frame
    drawMirrored(() => {
        canvasCtx.drawImage(
            results.image, 0, 0, canvasElement.width, canvasElement.height
        );
    });

    drawNoteBands();

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        // Draw hand landmarks
        drawMirrored(() => {
            for (const landmarks of results.multiHandLandmarks) {
                drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, { color: '#00FF00', lineWidth: 5 });
                drawLandmarks(canvasCtx, landmarks, { color: '#FF0000', lineWidth: 2 });
            }
        });

        // Play music based on hand position
        playMusicFromHandPosition(results.multiHandLandmarks[0]);
    } else {
        // Forget the old position so a returning hand doesn't trigger notes
        lastFingerPositions = null;

        // Stop playing if no hands are detected
        if (isPlaying) {
            releaseNotes();
            console.log('No hand detected, stopped all notes');
        }
    }
}

// Run a drawing function flipped horizontally, so the view acts like a mirror
function drawMirrored(draw) {
    canvasCtx.save();
    canvasCtx.translate(canvasElement.width, 0);
    canvasCtx.scale(-1, 1);
    draw();
    canvasCtx.restore();
}

// Draw a labeled band for each note, highlighting the ones being played
function drawNoteBands() {
    const { width, height } = canvasElement;
    const bandHeight = height / currentScale.length;

    canvasCtx.save();
    canvasCtx.font = 'bold 18px Arial, sans-serif';
    canvasCtx.textBaseline = 'middle';
    canvasCtx.lineWidth = 1;

    currentScale.forEach((note, index) => {
        // The lowest note is at the bottom of the frame
        const top = height - (index + 1) * bandHeight;

        if (currentNotes.includes(note)) {
            canvasCtx.fillStyle = 'rgba(52, 152, 219, 0.45)';
            canvasCtx.fillRect(0, top, width, bandHeight);
        }

        canvasCtx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        canvasCtx.strokeRect(0, top, width, bandHeight);

        // Dark backing keeps the label readable over any video
        canvasCtx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        canvasCtx.fillRect(0, top, 48, bandHeight);
        canvasCtx.fillStyle = 'white';
        canvasCtx.fillText(note, 10, top + bandHeight / 2);
    });

    canvasCtx.restore();
}

// Play music based on hand position
function playMusicFromHandPosition(landmarks) {
    // Calculate finger positions
    const fingerPositions = calculateFingerPositions(landmarks);
    
    // Display debug info before the last positions are overwritten below
    updateDebugInfo(fingerPositions);
    
    // Check if we have previous finger positions to compare
    if (lastFingerPositions) {
        // Determine which fingers have moved significantly
        const movedFingers = detectFingerMovement(fingerPositions, lastFingerPositions);
        
        // Play notes based on moved fingers
        if (movedFingers.length > 0 && Tone.now() - lastNoteTime > 0.1) {
            playNotesForFingers(movedFingers, fingerPositions);
            lastNoteTime = Tone.now();
        }
    }
    
    // Update last finger positions
    lastFingerPositions = fingerPositions;
}

// Calculate positions of each finger
function calculateFingerPositions(landmarks) {
    // Finger indices in MediaPipe hand landmarks
    const fingerTips = [4, 8, 12, 16, 20]; // thumb, index, middle, ring, pinky
    const fingerBases = [2, 5, 9, 13, 17]; // bases of each finger
    const wristIndex = 0; // Wrist landmark
    
    // Get wrist position as reference point
    const wrist = landmarks[wristIndex];
    
    // Calculate positions and extensions
    const positions = [];
    for (let i = 0; i < 5; i++) {
        const tip = landmarks[fingerTips[i]];
        const base = landmarks[fingerBases[i]];
        
        // Calculate distance between tip and base (extension)
        const extension = Math.sqrt(
            Math.pow(tip.x - base.x, 2) + 
            Math.pow(tip.y - base.y, 2) + 
            Math.pow(tip.z - base.z, 2)
        );
        
        // Calculate height (y-position) relative to the frame
        const height = 1 - tip.y; // Invert so higher = larger value
        
        // Calculate position relative to wrist (to help filter out whole hand movement)
        const relativeX = tip.x - wrist.x;
        const relativeY = tip.y - wrist.y;
        const relativeZ = tip.z - wrist.z;
        
        positions.push({
            x: tip.x,
            y: tip.y,
            z: tip.z,
            base,
            relativeX,
            relativeY,
            relativeZ,
            extension,
            height
        });
    }
    
    return positions;
}

// Detect which fingers have moved significantly
function detectFingerMovement(currentPositions, lastPositions) {
    const movedFingers = [];
    const movementThreshold = 0.015; // Sensitivity for finger movement
    
    for (let i = 0; i < 5; i++) {
        const current = currentPositions[i];
        const last = lastPositions[i];
        
        // Calculate finger extension change (how much the finger has bent)
        const extensionChange = Math.abs(current.extension - last.extension);
        
        // Calculate finger tip movement relative to the base (isolates finger movement from hand movement)
        const tipMovement = Math.sqrt(
            Math.pow(current.x - last.x, 2) + 
            Math.pow(current.y - last.y, 2) + 
            Math.pow(current.z - last.z, 2)
        );
        
        // Check if either extension change or tip movement exceeds threshold
        if (extensionChange > movementThreshold * 0.8 || tipMovement > movementThreshold) {
            // Calculate palm movement to filter out whole hand movements
            const isPalmMovement = isPalmMovingSignificantly(currentPositions, lastPositions);
            
            // Only add finger if it's not just the whole hand moving
            if (!isPalmMovement || extensionChange > movementThreshold * 1.5) {
                movedFingers.push(i);
                console.log(`Finger ${i} moved: extension change = ${extensionChange.toFixed(4)}, tip movement = ${tipMovement.toFixed(4)}`);
            }
        }
    }
    
    return movedFingers;
}

// Check if the whole palm is moving (to filter out whole hand movements)
function isPalmMovingSignificantly(currentPositions, lastPositions) {
    // Calculate average movement of all finger bases (palm movement)
    let totalMovement = 0;
    const palmMovementThreshold = 0.02;
    
    // Use the base knuckles as reference points. The thumb (0) is left out
    // because its base moves along with the thumb itself.
    const fingerBases = [1, 2, 3, 4];
    
    for (const i of fingerBases) {
        const current = currentPositions[i].base;
        const last = lastPositions[i].base;
        
        // Calculate base movement
        const movement = Math.sqrt(
            Math.pow(current.x - last.x, 2) + 
            Math.pow(current.y - last.y, 2) + 
            Math.pow(current.z - last.z, 2)
        );
        
        totalMovement += movement;
    }
    
    const avgPalmMovement = totalMovement / fingerBases.length;
    const isPalmMoving = avgPalmMovement > palmMovementThreshold;
    
    if (isPalmMoving) {
        console.log(`Palm moving: ${avgPalmMovement.toFixed(4)} > ${palmMovementThreshold}`);
    }
    
    return isPalmMoving;
}

// Play notes for the fingers that moved
function playNotesForFingers(movedFingers, fingerPositions) {
    if (!synthReady) return;
    
    // Stop currently playing notes
    if (currentNotes.length > 0) {
        releaseNotes();
        console.log('Released previous notes');
    }
    
    // Play new notes
    const notesToPlay = [];
    
    for (const fingerIndex of movedFingers) {
        // Map finger height to note index
        const position = fingerPositions[fingerIndex];
        const noteIndex = Math.floor(position.height * currentScale.length);
        const clampedNoteIndex = Math.max(0, Math.min(currentScale.length - 1, noteIndex));
        
        // Get the note to play
        const note = currentScale[clampedNoteIndex];
        if (!notesToPlay.includes(note)) {
            notesToPlay.push(note);
        }
    }
    
    // Play the notes
    if (notesToPlay.length > 0 && synth) {
        // Add a small delay to ensure previous notes are fully released
        setTimeout(() => {
            // The camera may have been stopped, or the instrument changed, during the delay
            if (!isRunning || !synthReady) return;
            
            try {
                // Only polyphonic instruments have releaseAll
                if (synth.releaseAll) {
                    synth.triggerAttack(notesToPlay);
                    currentNotes = notesToPlay;
                } else {
                    // Monophonic synth (like bass) can only play one note
                    synth.triggerAttack(notesToPlay[0]);
                    currentNotes = [notesToPlay[0]];
                }
                isPlaying = true;
                
                // Log the notes being played
                console.log('Playing notes:', currentNotes.join(', '));
                
                // For bass instrument, automatically release after a short time
                if (instrumentSelect.value === 'bass') {
                    bassReleaseTimer = setTimeout(releaseNotes, 800);
                }
            } catch (error) {
                console.error('Error playing notes:', error);
                // Try a simpler approach if the first one fails
                try {
                    if (notesToPlay.length === 1) {
                        synth.triggerAttackRelease(notesToPlay[0], "8n");
                    } else {
                        synth.triggerAttackRelease(notesToPlay, "8n");
                    }
                    console.log('Played notes using triggerAttackRelease');
                } catch (fallbackError) {
                    console.error('Fallback also failed:', fallbackError);
                }
            }
        }, 10);
    }
}

// Update debug information display
function updateDebugInfo(fingerPositions) {
    if (!fingerPositions) return;
    
    const fingerNames = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
    let debugText = '<strong>Finger Positions:</strong><br>';
    
    fingerPositions.forEach((pos, index) => {
        debugText += `${fingerNames[index]}: Extension: ${pos.extension.toFixed(2)}, Height: ${pos.height.toFixed(2)}<br>`;
    });
    
    if (currentNotes.length > 0) {
        debugText += `<br><strong>Playing:</strong> ${currentNotes.join(', ')}`;
    }
    
    // Add movement detection info
    if (lastFingerPositions) {
        debugText += `<br><br><strong>Movement Detection:</strong><br>`;
        debugText += `Threshold: ${0.015.toFixed(3)}<br>`;
        
        for (let i = 0; i < 5; i++) {
            const current = fingerPositions[i];
            const last = lastFingerPositions[i];
            const extensionChange = Math.abs(current.extension - last.extension);
            const movement = Math.sqrt(
                Math.pow(current.x - last.x, 2) + 
                Math.pow(current.y - last.y, 2) + 
                Math.pow(current.z - last.z, 2)
            );
            
            debugText += `${fingerNames[i]}: Movement: ${movement.toFixed(3)}, Extension Δ: ${extensionChange.toFixed(3)}<br>`;
        }
    }
    
    debugInfo.innerHTML = debugText;
}

// Helper function to draw connectors (from MediaPipe)
function drawConnectors(ctx, landmarks, connections, options) {
    const canvas = ctx.canvas;
    for (const connection of connections) {
        const from = landmarks[connection[0]];
        const to = landmarks[connection[1]];
        if (from && to) {
            ctx.beginPath();
            ctx.moveTo(from.x * canvas.width, from.y * canvas.height);
            ctx.lineTo(to.x * canvas.width, to.y * canvas.height);
            ctx.strokeStyle = options.color || 'white';
            ctx.lineWidth = options.lineWidth || 2;
            ctx.stroke();
        }
    }
}

// Helper function to draw landmarks (from MediaPipe)
function drawLandmarks(ctx, landmarks, options) {
    const canvas = ctx.canvas;
    for (const landmark of landmarks) {
        ctx.beginPath();
        ctx.arc(
            landmark.x * canvas.width,
            landmark.y * canvas.height,
            options.lineWidth * 2 || 4,
            0, 2 * Math.PI
        );
        ctx.fillStyle = options.color || 'red';
        ctx.fill();
    }
}

// MediaPipe hand connections (needed for drawing)
const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4], // Thumb
    [0, 5], [5, 6], [6, 7], [7, 8], // Index finger
    [5, 9], [9, 10], [10, 11], [11, 12], // Middle finger
    [9, 13], [13, 14], [14, 15], [15, 16], // Ring finger
    [13, 17], [17, 18], [18, 19], [19, 20], // Pinky
    [0, 17], [5, 9], [9, 13], [13, 17], // Palm
]; 