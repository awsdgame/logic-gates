  // DOM Elements
    const canvas = document.getElementById('circuit-canvas');
    const ctx = canvas.getContext('2d');
    const statusEl = document.getElementById('status');
    const truthModal = document.getElementById('truth-modal');
    const truthTableContainer = document.getElementById('truth-table-container');
    
    // Game State
    const gates = [];
    const wires = [];
    let gateId = 0;
    let wireId = 0;
    let selectedGateType = null;
    let draggingGate = null;
    let connectingGate = null;
    let isOutputConnection = false;
    let hoveredGate = null;
    
    // Constants
    const GATE_WIDTH = 80;
    const GATE_HEIGHT = 50;
    const CONNECTOR_RADIUS = 5;
    const GATE_COLORS = {
      INPUT: '#2ecc71',
      OUTPUT: '#e74c3c',
      DEFAULT: '#3498db'
    };
    
    // Initialize
    setupEventListeners();
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    
    function resizeCanvas() {
      const wrapper = document.getElementById('canvas-wrapper');
      canvas.width = Math.max(2000, wrapper.clientWidth);
      canvas.height = Math.max(2000, wrapper.clientHeight);
      drawAll();
    }
    
    function setupEventListeners() {
      // Toolbar buttons
      document.getElementById('toolbar').addEventListener('click', e => {
        if (e.target.dataset.gate) {
          selectedGateType = e.target.dataset.gate;
          statusEl.textContent = `Selected: ${selectedGateType}. Click on canvas to place`;
        } else if (e.target.id === 'simulate') {
          runSimulation();
        } else if (e.target.id === 'clear') {
          clearAll();
        } else if (e.target.id === 'show-truth') {
          showTruthTable();
        }
      });
      
      // Canvas interactions
      canvas.addEventListener('click', handleCanvasClick);
      canvas.addEventListener('mousedown', handleMouseDown);
      canvas.addEventListener('mousemove', handleMouseMove);
      canvas.addEventListener('mouseup', handleMouseUp);
      canvas.addEventListener('mouseleave', handleMouseLeave);
      
      // Truth table modal
      document.getElementById('close-truth').addEventListener('click', () => {
        truthModal.style.display = 'none';
      });
    }
    
    class Gate {
      constructor(type, x, y) {
        this.id = gateId++;
        this.type = type;
        this.x = x;
        this.y = y;
        this.inputs = [];
        this.outputs = [];
        this.value = 0;
        this.dragging = false;
      }
      
      get inputConnector() {
        return {
          x: this.x,
          y: this.y + GATE_HEIGHT / 2
        };
      }
      
      get outputConnector() {
        return {
          x: this.x + GATE_WIDTH,
          y: this.y + GATE_HEIGHT / 2
        };
      }
      
      draw(ctx) {
        // Draw gate body
        ctx.fillStyle = GATE_COLORS[this.type] || GATE_COLORS.DEFAULT;
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        
        // Special shapes for different gates
        if (this.type === 'NOT') {
          ctx.beginPath();
          ctx.moveTo(this.x, this.y);
          ctx.lineTo(this.x + GATE_WIDTH - 15, this.y + GATE_HEIGHT / 2);
          ctx.lineTo(this.x, this.y + GATE_HEIGHT);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          
          // NOT circle
          ctx.beginPath();
          ctx.arc(this.x + GATE_WIDTH - 8, this.y + GATE_HEIGHT / 2, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(this.x, this.y, GATE_WIDTH, GATE_HEIGHT);
          ctx.strokeRect(this.x, this.y, GATE_WIDTH, GATE_HEIGHT);
        }
        
        // Draw gate label
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(this.type, this.x + GATE_WIDTH / 2, this.y + GATE_HEIGHT / 2 + 5);
        
        // Draw connectors
        this.drawConnectors(ctx);
        
        // Draw value indicator
        if (this.value !== undefined) {
          const valueColor = this.value ? '#0f0' : '#f00';
          ctx.fillStyle = valueColor;
          ctx.beginPath();
          ctx.arc(
            this.type === 'INPUT' ? this.outputConnector.x : this.inputConnector.x,
            this.type === 'INPUT' ? this.outputConnector.y : this.inputConnector.y,
            CONNECTOR_RADIUS + 2,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }
      
      drawConnectors(ctx) {
        // Input connector (left side)
        if (this.type !== 'INPUT') {
          ctx.fillStyle = '#000';
          ctx.beginPath();
          ctx.arc(this.inputConnector.x, this.inputConnector.y, CONNECTOR_RADIUS, 0, Math.PI * 2);
          ctx.fill();
        }
        
        // Output connector (right side)
        if (this.type !== 'OUTPUT') {
          ctx.fillStyle = '#000';
          ctx.beginPath();
          ctx.arc(this.outputConnector.x, this.outputConnector.y, CONNECTOR_RADIUS, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      
      containsPoint(x, y) {
        return x >= this.x && x <= this.x + GATE_WIDTH &&
               y >= this.y && y <= this.y + GATE_HEIGHT;
      }
      
      getConnectorAt(x, y) {
        const inputDist = Math.sqrt(
          Math.pow(x - this.inputConnector.x, 2) + 
          Math.pow(y - this.inputConnector.y, 2)
        );
        
        const outputDist = Math.sqrt(
          Math.pow(x - this.outputConnector.x, 2) + 
          Math.pow(y - this.outputConnector.y, 2)
        );
        
        if (inputDist <= CONNECTOR_RADIUS && this.type !== 'INPUT') {
          return { type: 'input', x: this.inputConnector.x, y: this.inputConnector.y };
        }
        
        if (outputDist <= CONNECTOR_RADIUS && this.type !== 'OUTPUT') {
          return { type: 'output', x: this.outputConnector.x, y: this.outputConnector.y };
        }
        
        return null;
      }
    }
    
    class Wire {
      constructor(fromGate, toGate, fromOutput = true) {
        this.id = wireId++;
        this.fromGate = fromGate;
        this.toGate = toGate;
        this.fromOutput = fromOutput;
      }
      
      draw(ctx) {
        const start = this.fromOutput ? 
          this.fromGate.outputConnector : 
          this.fromGate.inputConnector;
        
        const end = this.fromOutput ? 
          this.toGate.inputConnector : 
          this.toGate.outputConnector;
        
        ctx.strokeStyle = this.fromGate.value ? '#0f0' : '#f00';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        
        // Draw a curved wire
        const cp1x = start.x + (end.x - start.x) * 0.5;
        const cp1y = start.y;
        const cp2x = start.x + (end.x - start.x) * 0.5;
        const cp2y = end.y;
        
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, end.x, end.y);
        ctx.stroke();
      }
    }
    
    function handleCanvasClick(e) {
      if (selectedGateType) {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        // Don't place gates on top of each other
        const overlapping = gates.some(gate => 
          Math.abs(gate.x - x) < GATE_WIDTH && 
          Math.abs(gate.y - y) < GATE_HEIGHT
        );
        
        if (!overlapping) {
          gates.push(new Gate(selectedGateType, x - GATE_WIDTH / 2, y - GATE_HEIGHT / 2));
          drawAll();
        }
      }
    }
    
    function handleMouseDown(e) {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      
      // Check if clicking on a gate connector
      for (const gate of gates) {
        const connector = gate.getConnectorAt(x, y);
        if (connector) {
          connectingGate = gate;
          isOutputConnection = connector.type === 'output';
          return;
        }
      }
      
      // Check if clicking on a gate to drag it
      for (let i = gates.length - 1; i >= 0; i--) {
        if (gates[i].containsPoint(x, y)) {
          draggingGate = gates[i];
          draggingGate.dragging = true;
          // Bring to front by removing and re-adding
          gates.push(gates.splice(i, 1)[0]);
          return;
        }
      }
    }
    
    function handleMouseMove(e) {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      
      // Handle gate dragging
      if (draggingGate) {
        draggingGate.x = x - GATE_WIDTH / 2;
        draggingGate.y = y - GATE_HEIGHT / 2;
        drawAll();
      }
      
      // Handle wire connection preview
      if (connectingGate) {
        drawAll();
        
        ctx.strokeStyle = '#999';
        ctx.lineWidth = 2;
        ctx.beginPath();
        
        const start = isOutputConnection ? 
          connectingGate.outputConnector : 
          connectingGate.inputConnector;
        
        ctx.moveTo(start.x, start.y);
        
        // Draw a curved line to mouse position
        const cp1x = start.x + (x - start.x) * 0.5;
        const cp1y = start.y;
        const cp2x = start.x + (x - start.x) * 0.5;
        const cp2y = y;
        
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y);
        ctx.stroke();
      }
      
      // Update hover state
      let newHoveredGate = null;
      for (const gate of gates) {
        if (gate.containsPoint(x, y)) {
          newHoveredGate = gate;
          break;
        }
      }
      
      if (hoveredGate !== newHoveredGate) {
        hoveredGate = newHoveredGate;
        drawAll();
      }
    }
    
    function handleMouseUp(e) {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      
      // Complete wire connection
      if (connectingGate) {
        for (const gate of gates) {
          if (gate !== connectingGate && gate.containsPoint(x, y)) {
            const connector = gate.getConnectorAt(x, y);
            
            if (connector && 
                ((isOutputConnection && connector.type === 'input') || 
                 (!isOutputConnection && connector.type === 'output'))) {
              
              if (isOutputConnection) {
                // Remove any existing wire to this input
                wires.forEach((wire, index) => {
                  if (wire.toGate === gate) {
                    wires.splice(index, 1);
                  }
                });
                
                // Connect output to input
                wires.push(new Wire(connectingGate, gate, true));
                
                // Update gate connections
                connectingGate.outputs.push(gate.id);
                gate.inputs.push(connectingGate.id);
              } else {
                // Connect input to output
                wires.push(new Wire(gate, connectingGate, false));
                
                // Update gate connections
                gate.outputs.push(connectingGate.id);
                connectingGate.inputs.push(gate.id);
              }
            }
          }
        }
        
        connectingGate = null;
        drawAll();
      }
      
      // Stop dragging
      if (draggingGate) {
        draggingGate.dragging = false;
        draggingGate = null;
      }
    }
    
    function handleMouseLeave() {
      if (draggingGate) {
        draggingGate.dragging = false;
        draggingGate = null;
      }
      connectingGate = null;
    }
    
    function runSimulation() {
      // Process all gates in order (inputs first, then logic gates, then outputs)
      const sortedGates = [...gates].sort((a, b) => {
        if (a.type === 'INPUT') return -1;
        if (b.type === 'INPUT') return 1;
        if (a.type === 'OUTPUT') return 1;
        if (b.type === 'OUTPUT') return -1;
        return 0;
      });
      
      for (const gate of sortedGates) {
        if (gate.type === 'INPUT') {
          // Toggle input values
          gate.value = gate.value ? 0 : 1;
        } else {
          // Calculate gate output based on inputs
          const inputValues = gate.inputs.map(id => 
            gates.find(g => g.id === id)?.value || 0
          );
          
          switch (gate.type) {
            case 'AND':
              gate.value = inputValues.every(v => v) ? 1 : 0;
              break;
            case 'OR':
              gate.value = inputValues.some(v => v) ? 1 : 0;
              break;
            case 'NOT':
              gate.value = inputValues[0] ? 0 : 1;
              break;
            case 'NAND':
              gate.value = inputValues.every(v => v) ? 0 : 1;
              break;
            case 'NOR':
              gate.value = inputValues.some(v => v) ? 0 : 1;
              break;
            case 'XOR':
              gate.value = inputValues.filter(v => v).length % 2 === 1 ? 1 : 0;
              break;
            case 'XNOR':
              gate.value = inputValues.filter(v => v).length % 2 === 0 ? 1 : 0;
              break;
            case 'OUTPUT':
              gate.value = inputValues[0] || 0;
              break;
          }
        }
      }
      
      drawAll();
    }
    
    function clearAll() {
      gates.length = 0;
      wires.length = 0;
      gateId = 0;
      wireId = 0;
      selectedGateType = null;
      drawAll();
    }
    
    function showTruthTable() {
      // Find all inputs and outputs
      const inputGates = gates.filter(g => g.type === 'INPUT');
      const outputGates = gates.filter(g => g.type === 'OUTPUT');
      
      if (inputGates.length === 0 || outputGates.length === 0) {
        alert("You need at least one INPUT and one OUTPUT gate to generate a truth table");
        return;
      }
      
      // Generate all possible input combinations
      const inputCombinations = [];
      const numInputs = inputGates.length;
      const numCombinations = Math.pow(2, numInputs);
      
      for (let i = 0; i < numCombinations; i++) {
        const combination = [];
        for (let j = 0; j < numInputs; j++) {
          combination.push((i >> (numInputs - 1 - j)) & 1);
        }
        inputCombinations.push(combination);
      }
      
      // Generate table HTML
      let html = '<table class="truth-table"><thead><tr>';
      
      // Input headers
      inputGates.forEach((gate, index) => {
        html += `<th>Input ${index + 1}</th>`;
      });
      
      // Output headers
      outputGates.forEach((gate, index) => {
        html += `<th>Output ${index + 1}</th>`;
      });
      
      html += '</tr></thead><tbody>';
      
      // Table rows
      inputCombinations.forEach(combination => {
        // Set input values
        inputGates.forEach((gate, index) => {
          gate.value = combination[index];
        });
        
        // Run simulation
        runSimulation();
        
        html += '<tr>';
        
        // Input values
        combination.forEach(value => {
          html += `<td>${value}</td>`;
        });
        
        // Output values
        outputGates.forEach(gate => {
          html += `<td>${gate.value}</td>`;
        });
        
        html += '</tr>';
      });
      
      html += '</tbody></table>';
      truthTableContainer.innerHTML = html;
      truthModal.style.display = 'flex';
    }
    
    function drawAll() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Draw wires first (so they're behind gates)
      for (const wire of wires) {
        wire.draw(ctx);
      }
      
      // Draw gates
      for (const gate of gates) {
        gate.draw(ctx);
        
        // Highlight hovered gate
        if (gate === hoveredGate || gate.dragging) {
          ctx.strokeStyle = '#f1c40f';
          ctx.lineWidth = 3;
          ctx.strokeRect(gate.x - 3, gate.y - 3, GATE_WIDTH + 6, GATE_HEIGHT + 6);
        }
      }
    }