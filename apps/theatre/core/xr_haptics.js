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
    PerfMonitor,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.OmegaXRHaptics = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
