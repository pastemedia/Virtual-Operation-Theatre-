// Omega Virtual OT 9.0 — WebXR Spatial Surgery Bridge, Dual-Rumble Haptic Force Feedback
// & Real-Time WebGL Performance / Draw-Call Telemetry Monitor.
(function (root) {
  'use strict';

  const HAPTIC_PROFILES = {
    tissue_contact: { weak: 0.18, strong: 0.08, ms: 35 },
    clip_snap: { weak: 0.45, strong: 0.72, ms: 55 },
    cautery_buzz: { weak: 0.32, strong: 0.14, ms: 40 },
    bone_ream: { weak: 0.65, strong: 0.55, ms: 75 },
    suture_knot: { weak: 0.35, strong: 0.25, ms: 45 },
    hazard_thump: { weak: 0.9, strong: 1.0, ms: 140 },
  };

  class HapticFeedbackEngine {
    constructor(navigatorObj = typeof navigator !== 'undefined' ? navigator : null) {
      this.nav = navigatorObj;
      this.enabled = true;
      this.lastPulseMs = 0;
      this.pulseCount = 0;
    }

    pulse(profileOrIntensity = 'tissue_contact', scale = 1.0, xrSession = null) {
      if (!this.enabled) return false;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - this.lastPulseMs < 28) return false;

      const prof =
        typeof profileOrIntensity === 'string'
          ? HAPTIC_PROFILES[profileOrIntensity] || HAPTIC_PROFILES.tissue_contact
          : {
              weak: Math.max(0, Math.min(1, Number(profileOrIntensity) || 0.2)),
              strong: Math.max(0, Math.min(1, Number(profileOrIntensity) * 0.7 || 0.15)),
              ms: 45,
            };

      const s = Math.max(0.1, Math.min(1.5, Number(scale) || 1.0));
      const weakMagnitude = Math.min(1.0, prof.weak * s);
      const strongMagnitude = Math.min(1.0, prof.strong * s);
      let fired = false;

      // 1. HTML5 Gamepad Dual-Rumble Actuator
      try {
        const pads = this.nav?.getGamepads ? this.nav.getGamepads() : null;
        if (pads) {
          for (const gp of pads) {
            if (!gp || !gp.connected) continue;
            if (gp.vibrationActuator && typeof gp.vibrationActuator.playEffect === 'function') {
              gp.vibrationActuator.playEffect('dual-rumble', {
                startDelay: 0,
                duration: prof.ms,
                weakMagnitude,
                strongMagnitude,
              });
              fired = true;
            } else if (gp.hapticActuators && gp.hapticActuators[0]?.pulse) {
              gp.hapticActuators[0].pulse(strongMagnitude, prof.ms);
              fired = true;
            }
          }
        }
      } catch {}

      // 2. WebXR Hand Controller Haptic Actuators
      try {
        if (xrSession?.inputSources) {
          for (const src of xrSession.inputSources) {
            const act = src?.gamepad?.hapticActuators?.[0];
            if (act && typeof act.pulse === 'function') {
              act.pulse(strongMagnitude, prof.ms);
              fired = true;
            }
          }
        }
      } catch {}

      if (fired) {
        this.lastPulseMs = now;
        this.pulseCount++;
      }
      return fired;
    }
  }

  class WebXRBridge {
    constructor(navigatorObj = typeof navigator !== 'undefined' ? navigator : null) {
      this.nav = navigatorObj;
      this.supported = false;
      this.activeSession = null;
    }

    async probeSupport() {
      try {
        if (this.nav?.xr && typeof this.nav.xr.isSessionSupported === 'function') {
          this.supported = await this.nav.xr.isSessionSupported('immersive-vr');
        } else {
          this.supported = false;
        }
      } catch {
        this.supported = false;
      }
      return this.supported;
    }

    async toggleSession(renderer) {
      if (this.activeSession) {
        await this.activeSession.end();
        this.activeSession = null;
        return { active: false, message: 'Exited WebXR Surgical VR Session.' };
      }
      if (!this.supported || !this.nav?.xr) {
        return {
          active: false,
          message: 'WebXR API ready — connect a VR/Spatial headset (Quest / Vision / OpenXR) to enter stereoscopic 3D OR.',
        };
      }
      try {
        const session = await this.nav.xr.requestSession('immersive-vr', {
          optionalFeatures: ['local-floor', 'hand-tracking'],
        });
        if (renderer?.xr) {
          renderer.xr.enabled = true;
          await renderer.xr.setSession(session);
        }
        this.activeSession = session;
        session.addEventListener('end', () => {
          this.activeSession = null;
        });
        return { active: true, message: 'Stereoscopic WebXR VR Operating Theatre active!' };
      } catch (err) {
        return { active: false, message: `WebXR session unavailable: ${err.message}` };
      }
    }

    /**
     * Poll 6-DOF WebXR hand controllers (Quest / Vision / OpenXR) and map live 3D poses,
     * triggers, and grip buttons directly into surgical instrument kinematics & haptics.
     */
    pollXRControllers(renderer, sim, haptics = null) {
      const session = this.activeSession || renderer?.xr?.getSession?.() || null;
      if (!session || !sim) {
        return { active: false, leftTracked: false, rightTracked: false, leftTrigger: false, rightTrigger: false };
      }
      const frame = renderer?.xr?.getFrame?.() || null;
      const refSpace = renderer?.xr?.getReferenceSpace?.() || null;
      const sources = session.inputSources || [];
      let leftTracked = false;
      let rightTracked = false;
      let leftTrigger = false;
      let rightTrigger = false;
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

      for (const src of sources) {
        const hand = src?.handedness;
        if (hand !== 'left' && hand !== 'right') continue;
        let pos = null;
        if (frame && refSpace && src.gripSpace && typeof frame.getPose === 'function') {
          const pose = frame.getPose(src.gripSpace, refSpace);
          if (pose?.transform?.position) pos = pose.transform.position;
        } else if (src.position) {
          pos = src.position;
        }

        const btns = src.gamepad?.buttons || [];
        const trigPressed = Boolean(btns[0]?.pressed || (btns[0]?.value ?? 0) > 0.45);
        const gripPressed = Boolean(btns[1]?.pressed || (btns[1]?.value ?? 0) > 0.55);

        if (pos) {
          // Map real-world meter workspace (~0.35m around surgical sterile field) to sim cm coordinates
          const sx = clamp(pos.x * 26, -12, 12);
          const sy = clamp((pos.y - 1.05) * 26, -9, 9);
          const sz = clamp((pos.z + 0.45) * 24, -8, 10);
          if (hand === 'left') {
            leftTracked = true;
            if (typeof sim.moveLeft === 'function') sim.moveLeft(sx, sy, sz);
            else if (sim.left) { sim.left.x = sx; sim.left.y = sy; sim.left.z = sz; }
          } else {
            rightTracked = true;
            if (typeof sim.moveRight === 'function') sim.moveRight(sx, sy, sz);
            else if (sim.right) { sim.right.x = sx; sim.right.y = sy; sim.right.z = sz; }
          }
        }

        if (hand === 'left') {
          leftTrigger = trigPressed;
          if ('leftGrasping' in sim) sim.leftGrasping = trigPressed || gripPressed;
          else if (sim.left) sim.left.grasping = trigPressed || gripPressed;
        } else {
          rightTrigger = trigPressed;
          if ('rightActive' in sim) sim.rightActive = trigPressed;
          else if (sim.right) sim.right.active = trigPressed;
          if (gripPressed && !this._lastRightGrip && typeof sim.performDiscreteAction === 'function') {
            sim.performDiscreteAction();
            haptics?.pulse?.('clip_snap', 0.9, session);
          }
          this._lastRightGrip = gripPressed;
        }
      }

      if ((leftTrigger || rightTrigger) && haptics) {
        haptics.pulse('tissue_contact', 0.55, session);
      }

      return { active: true, leftTracked, rightTracked, leftTrigger, rightTrigger };
    }
  }

  /**
   * Hands-Free Sterile Operating Room Voice Assistant (Web Speech API + deterministic parser).
   * Lets surgeons issue verbal commands without breaking sterility.
   */
  class ORVoiceAssistant {
    constructor(winObj = typeof window !== 'undefined' ? window : null) {
      this.win = winObj;
      this.recognition = null;
      this.listening = false;
      this.lastTranscript = '';
      this.commandCount = 0;
    }

    isSupported() {
      return Boolean(this.win && (this.win.SpeechRecognition || this.win.webkitSpeechRecognition));
    }

    static parseCommand(transcript) {
      const t = String(transcript || '').toLowerCase().trim();
      if (!t) return { matched: false, action: null, arg: null, label: '' };

      // Anesthesia & Resuscitation verbal orders
      if (/fluid|bolus|ringer|saline|crystalloid/.test(t)) return { matched: true, action: 'anesthesia', arg: 'fluid', label: 'Anesthesia: 250mL Crystalloid Bolus' };
      if (/phenylephrine|vasopressor|pressor|norepi|levophed/.test(t)) return { matched: true, action: 'anesthesia', arg: 'vasopressor', label: 'Anesthesia: Phenylephrine 100mcg' };
      if (/epinephrine|adrenaline|code\s*drug/.test(t)) return { matched: true, action: 'anesthesia', arg: 'epinephrine', label: 'Anesthesia: Epinephrine Bolus' };
      if (/blood|transfus|prbc|packed\s*cells/.test(t)) return { matched: true, action: 'anesthesia', arg: 'blood', label: 'Anesthesia: 1U PRBC Transfusion' };
      if (/oxygen|fio2|100\s*percent/.test(t)) return { matched: true, action: 'anesthesia', arg: 'fio2', label: 'Anesthesia: FiO2 100%' };

      // 3D Patient Scan Mesh & Deformable / PBR modes
      if (/3d\s*scan|patient\s*mesh|reconstruct|iso.?surface|mri\s*mesh|ct\s*mesh/.test(t)) return { matched: true, action: 'volume3d', arg: 'toggle', label: 'Toggle 3D Patient Scan Mesh' };
      if (/deformable|soft\s*tissue/.test(t)) return { matched: true, action: 'deformable', arg: 'toggle', label: 'Toggle 3D Soft-Tissue Physics' };
      if (/photoreal|pbr|fast\s*mode/.test(t)) return { matched: true, action: 'pbr', arg: 'toggle', label: 'Toggle Photorealistic PBR' };

      // Full-body anatomical display modes
      if (/sterile\s*drape|show\s*drape|draped/.test(t)) return { matched: true, action: 'body', arg: 'draped', label: 'Body View: Sterile Draped OR' };
      if (/full\s*body|undrape|show\s*body/.test(t)) return { matched: true, action: 'body', arg: 'full', label: 'Body View: Full Supine Patient' };
      if (/translucent|x-?ray\s*body|internal\s*organ/.test(t)) return { matched: true, action: 'body', arg: 'xray', label: 'Body View: Translucent Anatomy' };
      if (/close.?up\s*field|hide\s*body|field\s*only/.test(t)) return { matched: true, action: 'body', arg: 'field', label: 'Body View: Close-Up Operative Field' };

      // Camera presets
      if (/wide\s*view|overview|or\s*suite/.test(t)) return { matched: true, action: 'camera', arg: 'wide', label: 'Camera: Wide OR Suite' };
      if (/zoom\s*in|macro|close\s*view|laparoscope/.test(t)) return { matched: true, action: 'camera', arg: 'macro', label: 'Camera: Macro Operative Close-Up' };
      if (/overhead|top\s*view|bird/.test(t)) return { matched: true, action: 'camera', arg: 'overhead', label: 'Camera: Overhead Ceiling View' };
      if (/reset\s*view|recenter/.test(t)) return { matched: true, action: 'camera', arg: 'reset', label: 'Camera: Recenter View' };

      // Surgical instrument selection
      if (/cautery|diathermy|hook|bovie/.test(t)) return { matched: true, action: 'tool', arg: 'cautery', label: 'Instrument: Monopolar Cautery / Hook' };
      if (/clip|clipper|hemoclip/.test(t)) return { matched: true, action: 'tool', arg: 'clip', label: 'Instrument: Titanium Clip Applier' };
      if (/scissor|cut|metzenbaum/.test(t)) return { matched: true, action: 'tool', arg: 'scissors', label: 'Instrument: Laparoscopic Scissors' };
      if (/suction|irrigate|aspirate/.test(t)) return { matched: true, action: 'tool', arg: 'suction', label: 'Instrument: Suction-Irrigator' };
      if (/suture|needle|stitch/.test(t)) return { matched: true, action: 'tool', arg: 'suture', label: 'Instrument: Needle Driver / Suture' };
      if (/grasper|forceps|clamp/.test(t)) return { matched: true, action: 'tool', arg: 'grasper', label: 'Instrument: Grasper / Forceps' };

      // Safety checklist, CVS & UI
      if (/who\s*checklist|time\s*out|timeout|sign\s*in/.test(t)) return { matched: true, action: 'workflow', arg: 'who', label: 'Complete WHO Surgical Time-Out' };
      if (/confirm\s*cvs|critical\s*view/.test(t)) return { matched: true, action: 'workflow', arg: 'cvs', label: 'Confirm Critical View of Safety' };
      if (/medical\s*data|import\s*scan|patient\s*data/.test(t)) return { matched: true, action: 'ui', arg: 'medical_data', label: 'Open Real Medical Data Hub' };
      if (/pause/.test(t)) return { matched: true, action: 'sim', arg: 'pause', label: 'Pause Simulation' };
      if (/resume|continue|start/.test(t)) return { matched: true, action: 'sim', arg: 'resume', label: 'Resume Simulation' };

      return { matched: false, action: null, arg: null, label: `Unrecognized OR voice command: "${transcript}"` };
    }

    parseCommand(transcript) {
      this.lastTranscript = String(transcript || '');
      const res = ORVoiceAssistant.parseCommand(transcript);
      if (res.matched) this.commandCount++;
      return res;
    }

    toggle(onCommand, onStatus) {
      if (this.listening) {
        this.stop();
        onStatus?.({ listening: false, message: 'Hands-free OR Voice Assistant stopped.' });
        return false;
      }
      if (!this.isSupported()) {
        onStatus?.({
          listening: false,
          message: 'Browser Web Speech API unavailable — use Chrome/Edge mic or test via executeVoiceCommand().',
        });
        return false;
      }
      const Rec = this.win.SpeechRecognition || this.win.webkitSpeechRecognition;
      this.recognition = new Rec();
      this.recognition.continuous = true;
      this.recognition.interimResults = false;
      this.recognition.lang = 'en-US';
      this.recognition.onresult = (ev) => {
        const last = ev.results?.[ev.results.length - 1];
        const transcript = last?.[0]?.transcript || '';
        if (!transcript) return;
        const cmd = this.parseCommand(transcript);
        onCommand?.(cmd, transcript);
      };
      this.recognition.onerror = (ev) => {
        this.listening = false;
        onStatus?.({ listening: false, message: `OR Voice Mic error: ${ev.error || 'unavailable'}` });
      };
      this.recognition.onend = () => {
        this.listening = false;
        onStatus?.({ listening: false, message: 'OR Voice Assistant idle.' });
      };
      this.recognition.start();
      this.listening = true;
      onStatus?.({ listening: true, message: 'Listening for sterile OR voice orders (e.g. "give fluids", "show drapes", "3D scan")...' });
      return true;
    }

    stop() {
      try {
        this.recognition?.stop?.();
      } catch {}
      this.listening = false;
    }
  }

  class PerfMonitor {
    constructor() {
      this.frames = 0;
      this.accumS = 0;
      this.fps = 60;
      this.frameMs = 16.6;
      this.drawCalls = 0;
      this.triangles = 0;
      this.cachedMaterials = 0;
      this.deformableVerts = 0;
    }

    sample(dt, renderer, extra = {}) {
      this.frames++;
      this.accumS += Math.max(0.001, dt);
      if (this.accumS >= 0.45) {
        this.fps = Math.round(this.frames / this.accumS);
        this.frameMs = Number(((this.accumS / this.frames) * 1000).toFixed(1));
        this.frames = 0;
        this.accumS = 0;
      }
      if (renderer?.info?.render) {
        this.drawCalls = renderer.info.render.calls || 0;
        this.triangles = renderer.info.render.triangles || 0;
      }
      if (Number.isFinite(extra.cachedMaterials)) this.cachedMaterials = extra.cachedMaterials;
      if (Number.isFinite(extra.deformableVerts)) this.deformableVerts = extra.deformableVerts;
      return this.snapshot();
    }

    snapshot() {
      return {
        fps: this.fps,
        frameMs: this.frameMs,
        drawCalls: this.drawCalls,
        triangles: this.triangles,
        cachedMaterials: this.cachedMaterials,
        deformableVerts: this.deformableVerts,
      };
    }

    formatChip() {
      return `${this.fps} FPS · ${this.drawCalls} calls · ${(this.triangles / 1000).toFixed(1)}k tris`;
    }
  }

  const api = {
    HAPTIC_PROFILES,
    HapticFeedbackEngine,
    WebXRBridge,
    ORVoiceAssistant,
    PerfMonitor,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaXRHaptics = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
