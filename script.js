const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Game configuration
const gridSize = 20;
const tileCount = canvas.width / gridSize;

// Game state
let snake = [
    {x: 10, y: 10}
];
let food = {x: 15, y: 15};
let dx = 0;
let dy = 0;
let score = 0;
let gameRunning = true;
let tick = 0; // drives subtle animations

// Food size dynamics
const maxFoodSize = (gridSize / 2 - 2) * 1.35; // starts bigger
const minFoodSize = (gridSize / 2 - 2) * 0.75; // stops shrinking here
const foodShrinkPerTick = 0.06; // shrink rate per frame tick
let foodSize = maxFoodSize;


// Audio context for sound effects
const audioContext = new (window.AudioContext || window.webkitAudioContext)();

// Helper function to resume audio context if suspended
async function resumeAudio() {
    if (audioContext.state === 'suspended') {
        await audioContext.resume();
    }
}

// Function to play pop sound when snake eats food
function playPopSound() {
    resumeAudio(); // Resume audio context if needed
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(400, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(600, audioContext.currentTime + 0.1);
    
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.15);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.15);
}

// Function to play game over sound
function playGameOverSound() {
    resumeAudio(); // Resume audio context if needed
    const now = audioContext.currentTime;
    
    // First tone - descending buzz
    const oscillator1 = audioContext.createOscillator();
    const gainNode1 = audioContext.createGain();
    oscillator1.connect(gainNode1);
    gainNode1.connect(audioContext.destination);
    
    oscillator1.type = 'sawtooth';
    oscillator1.frequency.setValueAtTime(300, now);
    oscillator1.frequency.exponentialRampToValueAtTime(150, now + 0.4);
    
    gainNode1.gain.setValueAtTime(0.4, now);
    gainNode1.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
    
    oscillator1.start(now);
    oscillator1.stop(now + 0.4);
    
    // Second tone - low rumble
    const oscillator2 = audioContext.createOscillator();
    const gainNode2 = audioContext.createGain();
    oscillator2.connect(gainNode2);
    gainNode2.connect(audioContext.destination);
    
    oscillator2.type = 'square';
    oscillator2.frequency.setValueAtTime(100, now + 0.2);
    oscillator2.frequency.exponentialRampToValueAtTime(50, now + 0.6);
    
    gainNode2.gain.setValueAtTime(0.3, now + 0.2);
    gainNode2.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
    
    oscillator2.start(now + 0.2);
    oscillator2.stop(now + 0.6);
}

// Initial snake length (5 segments)
for (let i = 0; i < 4; i++) {
    snake.push({x: 10 - (i + 1), y: 10});
}

// Generate random food position
function randomFood() {
    food = {
        x: Math.floor(Math.random() * tileCount),
        y: Math.floor(Math.random() * tileCount)
    };
    // Reset food size whenever new food spawns
    foodSize = maxFoodSize;
}

// Draw game elements
function drawGame() {
    // Clear canvas
    clearCanvas();
    
    // Draw snake
    drawSnake();
    
    // Draw food
    drawFood();
    
    // Move snake
    if (gameRunning) {
        moveSnake();
        checkCollision();
        checkFood();
    }
}

function clearCanvas() {
    // Soft animated gradient background
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    const hueShift = (tick * 1) % 360;
    grad.addColorStop(0, `hsla(${(120 + hueShift) % 360}, 60%, 92%, 1)`);
    grad.addColorStop(1, `hsla(${(180 + hueShift) % 360}, 60%, 96%, 1)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle grid
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.06)';
    ctx.beginPath();
    for (let i = 0; i <= tileCount; i++) {
        const pos = i * gridSize + 0.5; // crisp lines
        // vertical
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, canvas.height);
        // horizontal
        ctx.moveTo(0, pos);
        ctx.lineTo(canvas.width, pos);
    }
    ctx.stroke();

    // Inner border for definition
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.15)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
}

function drawRoundedRectPath(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
}

function drawSnake() {
    const segmentSize = gridSize - 2;
    const waveAmp = 1.2; // subtle wiggle
    const waveFreq = 0.6;
    snake.forEach((segment, index) => {
        const baseX = segment.x * gridSize;
        const baseY = segment.y * gridSize;
        const isHead = index === 0;

        // Small per-segment wave offset (visual only)
        const wave = Math.sin((tick * 0.3) + index * waveFreq) * waveAmp;
        let offX = 0, offY = 0;
        if (dx > 0) { offY = wave; } // moving right: wiggle vertically
        else if (dx < 0) { offY = wave; }
        else if (dy > 0) { offX = wave; } // moving down/up: wiggle horizontally
        else if (dy < 0) { offX = wave; }

        const x = baseX + offX;
        const y = baseY + offY;

        // Rainbow body gradient flowing along body
        const hue = (tick * 2 + index * 15) % 360;
        const grad = ctx.createLinearGradient(x, y, x, y + segmentSize);
        grad.addColorStop(0, `hsl(${hue}, 85%, 60%)`);
        grad.addColorStop(0.6, `hsl(${(hue + 20) % 360}, 85%, 55%)`);
        grad.addColorStop(1, `hsl(${(hue + 40) % 360}, 85%, 50%)`);

        // Soft glow matching color
        ctx.shadowColor = `hsla(${hue}, 90%, 45%, 0.35)`;
        ctx.shadowBlur = 9;

        // Rounded segment
        drawRoundedRectPath(x, y, segmentSize, segmentSize, 7);
        ctx.fillStyle = grad;
        ctx.fill();

        // Friendly band highlight
        if (!isHead && index % 3 === 0) {
            ctx.shadowBlur = 0;
            ctx.globalAlpha = 0.5;
            ctx.fillStyle = `hsla(${(hue + 140) % 360}, 70%, 45%, 0.6)`;
            const bandH = Math.max(3, segmentSize * 0.18);
            ctx.fillRect(x + 2, y + segmentSize / 2 - bandH / 2, segmentSize - 4, bandH);
            ctx.globalAlpha = 1;
        }

        // Outline
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = `hsl(${(hue - 30 + 360) % 360}, 70%, 28%)`;
        ctx.stroke();

        // Head details: eyes, blush, flickering tongue
        if (isHead) {
            // Eyes
            ctx.fillStyle = 'white';
            if (dx > 0) {
                ctx.fillRect(x + 12, y + 5, 3, 3);
                ctx.fillRect(x + 12, y + 12, 3, 3);
            } else if (dx < 0) {
                ctx.fillRect(x + 5, y + 5, 3, 3);
                ctx.fillRect(x + 5, y + 12, 3, 3);
            } else if (dy > 0) {
                ctx.fillRect(x + 5, y + 12, 3, 3);
                ctx.fillRect(x + 12, y + 12, 3, 3);
            } else {
                ctx.fillRect(x + 5, y + 5, 3, 3);
                ctx.fillRect(x + 12, y + 5, 3, 3);
            }

            // Smile
            ctx.strokeStyle = '#2b2b2b';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(x + segmentSize / 2, y + segmentSize * 0.62, segmentSize * 0.24, 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.stroke();

            // Blush
            ctx.fillStyle = 'rgba(255, 120, 150, 0.6)';
            ctx.beginPath();
            ctx.arc(x + 4, y + segmentSize * 0.62, 2, 0, 2 * Math.PI);
            ctx.arc(x + segmentSize - 4, y + segmentSize * 0.62, 2, 0, 2 * Math.PI);
            ctx.fill();

            // Tongue flick (appears every other tick)
            if ((tick % 20) < 10) {
                ctx.fillStyle = 'hsl(0, 80%, 60%)';
                ctx.beginPath();
                let tx = x + segmentSize / 2;
                let ty = y + segmentSize / 2;
                if (dx > 0) { // right
                    ctx.moveTo(x + segmentSize - 1, ty - 2);
                    ctx.lineTo(x + segmentSize + 6, ty);
                    ctx.lineTo(x + segmentSize - 1, ty + 2);
                } else if (dx < 0) {
                    ctx.moveTo(x + 1, ty - 2);
                    ctx.lineTo(x - 6, ty);
                    ctx.lineTo(x + 1, ty + 2);
                } else if (dy > 0) {
                    ctx.moveTo(tx - 2, y + segmentSize - 1);
                    ctx.lineTo(tx, y + segmentSize + 6);
                    ctx.lineTo(tx + 2, y + segmentSize - 1);
                } else { // up or idle
                    ctx.moveTo(tx - 2, y + 1);
                    ctx.lineTo(tx, y - 6);
                    ctx.lineTo(tx + 2, y + 1);
                }
                ctx.closePath();
                ctx.fill();
            }
        }
    });
}

function drawFood() {
    const cx = food.x * gridSize + gridSize / 2;
    const cy = food.y * gridSize + gridSize / 2;
    // Shrink toward minimum with a subtle pulse for life
    const pulse = 0.96 + 0.04 * Math.sin(tick * 0.4);
    const radius = Math.max(minFoodSize, foodSize) * pulse;

    // Glow
    ctx.shadowColor = 'rgba(255, 170, 30, 0.6)';
    ctx.shadowBlur = 16;

    // Glossy radial gradient
    const grad = ctx.createRadialGradient(cx - radius * 0.4, cy - radius * 0.4, radius * 0.1, cx, cy, radius);
    grad.addColorStop(0, '#ffd28a');
    grad.addColorStop(0.6, '#ffa31a');
    grad.addColorStop(1, '#ff8c00');

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
    ctx.fillStyle = grad;
    ctx.fill();

    // Outline
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#cc6f00';
    ctx.stroke();

    // Rotating glossy highlight
    const angle = (tick * 0.2) % (Math.PI * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    const shineGrad = ctx.createLinearGradient(-radius, 0, radius, 0);
    shineGrad.addColorStop(0.35, 'rgba(255,255,255,0)');
    shineGrad.addColorStop(0.5, 'rgba(255,255,255,0.5)');
    shineGrad.addColorStop(0.65, 'rgba(255,255,255,0)');
    ctx.fillStyle = shineGrad;
    ctx.fillRect(-radius, -radius * 0.2, radius * 2, radius * 0.4);
    ctx.restore();

    // Ripple ring (expands and fades)
    const rippleT = (tick % 60) / 60; // 0..1
    ctx.beginPath();
    ctx.arc(cx, cy, radius + rippleT * 10, 0, 2 * Math.PI);
    ctx.strokeStyle = `rgba(255, 200, 120, ${0.35 * (1 - rippleT)})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Orbiting sparkles
    const numSparkles = 4;
    for (let i = 0; i < numSparkles; i++) {
        const a = angle + (i * (2 * Math.PI / numSparkles));
        const r = radius + 6;
        const sx = cx + Math.cos(a) * r;
        const sy = cy + Math.sin(a) * r;
        ctx.beginPath();
        ctx.arc(sx, sy, 2, 0, 2 * Math.PI);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fill();
    }

    // Cute face
    ctx.fillStyle = '#2b2b2b';
    const eyeOffsetX = radius * 0.35;
    const eyeOffsetY = radius * 0.2;
    const eyeSize = Math.max(2, radius * 0.12);
    ctx.beginPath();
    ctx.arc(cx - eyeOffsetX, cy - eyeOffsetY, eyeSize, 0, 2 * Math.PI);
    ctx.arc(cx + eyeOffsetX, cy - eyeOffsetY, eyeSize, 0, 2 * Math.PI);
    ctx.fill();

    // Smile
    ctx.strokeStyle = '#2b2b2b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const smileRadius = radius * 0.45;
    ctx.arc(cx, cy + radius * 0.05, smileRadius * 0.6, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // Progressively shrink for next frame
    foodSize = Math.max(minFoodSize, foodSize - foodShrinkPerTick);
}

function moveSnake() {
    // Don't move if no direction is set yet
    if (dx === 0 && dy === 0) {
        return;
    }
    
    const head = {x: snake[0].x + dx, y: snake[0].y + dy};
    snake.unshift(head);
    
    // Only remove tail if not eating food
    if (head.x === food.x && head.y === food.y) {
        score += 1;
        document.getElementById('score').textContent = score;
        playPopSound(); // Play pop sound when eating food
        randomFood();
    } else {
        snake.pop();
    }
}

function checkCollision() {
    const head = snake[0];
    
    // Check wall collision
    if (head.x < 0 || head.x >= tileCount || head.y < 0 || head.y >= tileCount) {
        gameOver();
        return;
    }
    
    // Check self collision (tail)
    for (let i = 1; i < snake.length; i++) {
        if (head.x === snake[i].x && head.y === snake[i].y) {
            gameOver();
            return;
        }
    }
}

function checkFood() {
    const head = snake[0];
    
    // Check if snake ate food
    if (head.x === food.x && head.y === food.y) {
        randomFood();
        
        // Make sure food doesn't spawn on snake
        for (let segment of snake) {
            if (segment.x === food.x && segment.y === food.y) {
                randomFood();
            }
        }
    }
}

function gameOver() {
    gameRunning = false;
    playGameOverSound(); // Play game over sound
    document.getElementById('finalScore').textContent = score;
    document.getElementById('gameOver').classList.remove('hidden');
}

function restartGame() {
    snake = [{x: 10, y: 10}];
    dx = 0;
    dy = 0;
    score = 0;
    gameRunning = true;
    document.getElementById('score').textContent = score;
    document.getElementById('gameOver').classList.add('hidden');
    
    // Reset snake to initial length
    for (let i = 0; i < 4; i++) {
        snake.push({x: 10 - (i + 1), y: 10});
    }
    
    randomFood();
}

// Keyboard controls
document.addEventListener('keydown', (e) => {
    if (!gameRunning) return;
    
    // Prevent snake from reversing into itself
    switch(e.key) {
        case 'ArrowUp':
            if (dy !== 1) {
                dx = 0;
                dy = -1;
            }
            break;
        case 'ArrowDown':
            if (dy !== -1) {
                dx = 0;
                dy = 1;
            }
            break;
        case 'ArrowLeft':
            if (dx !== 1) {
                dx = -1;
                dy = 0;
            }
            break;
        case 'ArrowRight':
            if (dx !== -1) {
                dx = 1;
                dy = 0;
            }
            break;
    }
});

// Function to change direction (used by mobile controls)
function changeDirection(direction) {
    if (!gameRunning) return;
    
    switch(direction) {
        case 'up':
            if (dy !== 1) {
                dx = 0;
                dy = -1;
            }
            break;
        case 'down':
            if (dy !== -1) {
                dx = 0;
                dy = 1;
            }
            break;
        case 'left':
            if (dx !== 1) {
                dx = -1;
                dy = 0;
            }
            break;
        case 'right':
            if (dx !== -1) {
                dx = 1;
                dy = 0;
            }
            break;
    }
}

// Mobile button controls
function bindMobileButtons() {
    const buttons = document.querySelectorAll('.direction-btn');
    buttons.forEach((button) => {
        const handler = (event) => {
            if (event) event.preventDefault();
            const direction = button.getAttribute('data-direction');
            changeDirection(direction);
        };

        // Prefer Pointer Events when supported
        if (window.PointerEvent) {
            button.addEventListener('pointerdown', handler, { passive: false });
        } else {
            // Fallbacks
            button.addEventListener('touchstart', handler, { passive: false });
            button.addEventListener('mousedown', handler);
        }

        // Always include click as a safety net
        button.addEventListener('click', handler);
    });
}

// Ensure bindings after DOM is fully parsed
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindMobileButtons);
} else {
    bindMobileButtons();
}

// Touch/Swipe gestures for mobile
// Swipe and touch gesture controls removed as requested

// Start game loop
function gameLoop() {
    drawGame();
    setTimeout(() => {
        requestAnimationFrame(gameLoop);
    }, 100);
}

gameLoop();

// Update tick for animation cadence
setInterval(() => { tick++; }, 100);

