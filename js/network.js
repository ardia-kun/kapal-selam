import { MQTT_BROKER_URL, BC_CHANNEL_NAME } from './config.js';

export class RealtimeClient {
  constructor() {
    this.client = null;
    this.connected = false;
    this.connecting = false;
    this.subscriptions = new Set();
    this.onMessage = null;
    this.onStatusChange = null;
    this.bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(BC_CHANNEL_NAME) : null;
  }

  connect() {
    if (this.connected && this.client) return Promise.resolve(true);
    if (this.connecting && this._p) return this._p;
    this.connecting = true;

    this._p = new Promise((resolve) => {
      if (typeof window.mqtt === 'undefined') {
        this.connecting = false;
        this.connected = false;
        this.onStatusChange?.(false);
        return resolve(false);
      }

      try {
        const clientId = 'lpn_' + Math.random().toString(36).slice(2, 10);
        const c = window.mqtt.connect(MQTT_BROKER_URL, {
          clientId,
          clean: true,
          connectTimeout: 8000,
          reconnectPeriod: 2000
        });
        this.client = c;
        let resolved = false;
        const done = (ok) => {
          if (!resolved) {
            resolved = true;
            this.connecting = false;
            resolve(ok);
          }
        };
        const timer = setTimeout(() => {
          if (!this.connected) {
            this.onStatusChange?.(false);
            done(false);
          }
        }, 8500);

        c.on('connect', () => {
          clearTimeout(timer);
          this.connected = true;
          this.subscriptions.forEach((t) => c.subscribe(t));
          this.onStatusChange?.(true);
          done(true);
        });
        c.on('message', (topic, payload) => {
          this.onMessage?.(topic, payload.toString());
        });
        c.on('close', () => {
          this.connected = false;
          this.onStatusChange?.(false);
        });
        c.on('error', () => {});
      } catch (_) {
        this.connecting = false;
        this.connected = false;
        this.onStatusChange?.(false);
        resolve(false);
      }
    });
    return this._p;
  }

  subscribe(topic) {
    this.subscriptions.add(topic);
    if (this.client && this.connected) this.client.subscribe(topic);
  }

  unsubscribe(topic) {
    this.subscriptions.delete(topic);
    if (this.client && this.connected) this.client.unsubscribe(topic);
  }

  publish(topic, payloadObj, retain = false) {
    if (this.client && this.connected) {
      this.client.publish(topic, JSON.stringify(payloadObj), { retain: !!retain, qos: 0 });
      return true;
    }
    return false;
  }

  postLocal(msgObj) {
    try { this.bc?.postMessage(msgObj); } catch (_) {}
  }

  onLocal(handler) {
    if (this.bc) this.bc.onmessage = (ev) => handler(ev?.data);
  }
}
