/**
 * Scratch2Maqueen extension for Xcratch (loadable .mjs).
 *
 * Controls a Maqueen Lite or Maqueen Lite V5 robot car through a
 * micro:bit running the Scratch2Maqueen firmware, over Web Bluetooth.
 * The wire protocol is identical to the scratch-vm built-in version
 * of this extension: service 0xF005, notify characteristic ...da01,
 * write characteristic ...da02, command frames [0xA0, slot, lo, hi].
 *
 * Differences from the built-in version: the vm's BLE io class is
 * re-implemented inside this module, with two transports chosen
 * per environment — Web Bluetooth where the browser offers it
 * (Chrome / Edge), and Scratch Link elsewhere (the desktop
 * Scratch Link app, or Scrub's ScratchLinkKit on iPad). Connection
 * works both from the editor's connection (status) button and from
 * the connect block: this module registers its peripheral object
 * with the runtime, following the same scan / connect / disconnect
 * protocol as the vm's own BLE classes.
 *
 * This is an extension for Xcratch.
 */

// Block and argument types (values match scratch-vm's
// extension-support modules, which the Xcratch build normally
// bundles; a standalone module defines the ones it uses).
const BlockType = {
    COMMAND: 'command',
    REPORTER: 'reporter',
    BOOLEAN: 'Boolean',
    HAT: 'hat'
};
const ArgumentType = {
    NUMBER: 'number',
    STRING: 'string',
    BOOLEAN: 'Boolean',
    MATRIX: 'matrix',
    COLOR: 'color'
};

/**
 * Formatter to translate the messages in this extension.
 * This will be replaced by the one the loader injects.
 * @param {object} messageData - data for format-message
 * @returns {string} - translated message for the current locale
 */
let formatMessage = messageData => messageData.default;

/**
 * Icon png to be displayed at the left edge of each extension block, encoded as a data URI.
 * @type {string}
 */
const blockIconURI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAYAAACM/rhtAAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAACXBIWXMAAAsTAAALEwEAmpwYAAADSGlUWHRYTUw6Y29tLmFkb2JlLnhtcAAAAAAAPHg6eG1wbWV0YSB4bWxuczp4PSJhZG9iZTpuczptZXRhLyIgeDp4bXB0az0iWE1QIENvcmUgNS40LjAiPgogICA8cmRmOlJERiB4bWxuczpyZGY9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMiPgogICAgICA8cmRmOkRlc2NyaXB0aW9uIHJkZjphYm91dD0iIgogICAgICAgICAgICB4bWxuczp4bXA9Imh0dHA6Ly9ucy5hZG9iZS5jb20veGFwLzEuMC8iCiAgICAgICAgICAgIHhtbG5zOnRpZmY9Imh0dHA6Ly9ucy5hZG9iZS5jb20vdGlmZi8xLjAvIgogICAgICAgICAgICB4bWxuczpleGlmPSJodHRwOi8vbnMuYWRvYmUuY29tL2V4aWYvMS4wLyI+CiAgICAgICAgIDx4bXA6TW9kaWZ5RGF0ZT4yMDE5LTEwLTIwVDAyOjEwOjE3PC94bXA6TW9kaWZ5RGF0ZT4KICAgICAgICAgPHhtcDpDcmVhdG9yVG9vbD5QaXhlbG1hdG9yIDMuOC42PC94bXA6Q3JlYXRvclRvb2w+CiAgICAgICAgIDx0aWZmOk9yaWVudGF0aW9uPjE8L3RpZmY6T3JpZW50YXRpb24+CiAgICAgICAgIDx0aWZmOlJlc29sdXRpb25Vbml0PjI8L3RpZmY6UmVzb2x1dGlvblVuaXQ+CiAgICAgICAgIDx0aWZmOkNvbXByZXNzaW9uPjA8L3RpZmY6Q29tcHJlc3Npb24+CiAgICAgICAgIDxleGlmOlBpeGVsWERpbWVuc2lvbj4yNDA8L2V4aWY6UGl4ZWxYRGltZW5zaW9uPgogICAgICAgICA8ZXhpZjpDb2xvclNwYWNlPjE8L2V4aWY6Q29sb3JTcGFjZT4KICAgICAgICAgPGV4aWY6UGl4ZWxZRGltZW5zaW9uPjI0MDwvZXhpZjpQaXhlbFlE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';

const EXTENSION_ID = 'scratch2maqueen';
let extensionURL = '';

/**
 * Enum for micro:bit BLE commands used by the firmware protocol.
 * @readonly
 * @enum {number}
 */
const BLECommand = {
    CMD_DISPLAY_TEXT: 0x81,
    CMD_DISPLAY_LED: 0x82,
    CMD_UNDERGLOW: 0x83,
    CMD_TONE: 0x85,
    CMD_SLOT_VALUE: 0xA0
};

/**
 * Enum for the micro:bit BLE UUIDs of the firmware service.
 * @readonly
 * @enum {string}
 */
const BLEUUID = {
    service: 0xf005,
    rxChar: '5261da01-fa7e-42ab-850b-7c80220097cc',
    txChar: '5261da02-fa7e-42ab-850b-7c80220097cc'
};

/**
 * A time interval to wait (in milliseconds) while a block that sends a BLE message is running.
 * @type {number}
 */
const BLESendInterval = 100;

/**
 * The unit-value of the gravitational acceleration from Micro:bit.
 * @type {number}
 */
const G = 1024;

/**
 * Encode bytes as a base64 string with the browser-native
 * functions. (The vm's Base64Util relies on an npm package whose
 * browser build performs an unguarded Node Buffer check, which
 * breaks outside Chrome.)
 * @param {Uint8Array} bytes - the bytes to encode.
 * @returns {string} - the base64 string.
 */
const bytesToBase64 = bytes => {
    let binary = '';
    for (const value of bytes) binary += String.fromCharCode(value);
    return btoa(binary);
};

/**
 * Decode a base64 string into bytes.
 * @param {string} base64 - the base64 string.
 * @returns {Uint8Array} - the decoded bytes.
 */
const base64ToBytes = base64 => {
    const binary = atob(base64);
    return Uint8Array.from(binary, value => value.charCodeAt(0));
};

/**
 * @param {object} [navigatorObject] - the navigator to inspect.
 * @returns {boolean} - whether Web Bluetooth device picking is available.
 */
const supportsWebBluetooth = (navigatorObject = typeof navigator === 'undefined' ? null : navigator) =>
    Boolean(navigatorObject && navigatorObject.bluetooth &&
        typeof navigatorObject.bluetooth.requestDevice === 'function');

/**
 * @param {*} candidate - the value to test.
 * @returns {boolean} - whether the candidate is a Scratch Link socket
 * class that reports compatibility with the Safari helper protocol.
 */
const isScratchLinkSocketClass = candidate => Boolean(candidate &&
    typeof candidate === 'function' &&
    typeof candidate.isSafariHelperCompatible === 'function' &&
    candidate.isSafariHelperCompatible());

/**
 * Find the socket class injected by Scrub (ScratchLinkKit), if any.
 * Scrub publishes it as Scratch.ScratchLinkSafariSocket or as the
 * global ScratchLinkKit.Socket.
 * @param {object} [scope] - the global scope to inspect.
 * @returns {Function|null} - the socket class, or null when absent.
 */
const getScrubSocketClass = (scope = typeof self === 'undefined' ? null : self) => {
    const publishedSocket = scope && scope.Scratch && scope.Scratch.ScratchLinkSafariSocket;
    if (isScratchLinkSocketClass(publishedSocket)) return publishedSocket;
    try {
        // eslint-disable-next-line no-undef
        const injectedSocket = typeof ScratchLinkKit === 'undefined' ? null : ScratchLinkKit.Socket;
        return isScratchLinkSocketClass(injectedSocket) ? injectedSocket : null;
    } catch (e) {
        return null;
    }
};

/**
 * How long to wait for Scrub's BLE session to acknowledge a
 * discover request before retrying it (mirrors the Root extension).
 * @type {number}
 */
const SCRUB_DISCOVERY_ACK_TIMEOUT_MS = 1000;

/**
 * How many times to retry the discover request in Scrub.
 * @type {number}
 */
const SCRUB_DISCOVERY_ACK_ATTEMPTS = 30;

/**
 * A Scratch Link BLE session: a compact re-implementation of the
 * vm's io/ble.js and its JSON-RPC layer, which a standalone
 * extension module cannot import. It talks to a Scratch Link
 * socket obtained from the runtime, or to the socket class Scrub
 * injects (ScratchLinkKit), and drives the editor's connection UI
 * through the same runtime events as the vm's own BLE class.
 */
class ScratchLinkSession {

    /**
     * @param {Runtime} runtime - the runtime (or an isolated facade
     * exposing constructor / emit / getScratchLinkSocket when the
     * socket comes from Scrub).
     * @param {object} handlers - session callbacks.
     * @param {Function} handlers.onConnected - called once the peripheral is connected.
     * @param {Function} handlers.onMessage - called with the base64 message of each notification.
     * @param {Function} handlers.onReset - called when the connection is lost.
     * @param {boolean} handlers.scrubRetry - retry discover until Scrub's session acknowledges it.
     */
    constructor (runtime, handlers) {
        this._runtime = runtime;
        this._extensionId = EXTENSION_ID;
        this._peripheralOptions = {filters: [{services: [BLEUUID.service]}]};
        this._onConnected = handlers.onConnected;
        this._onMessage = handlers.onMessage;
        this._onReset = handlers.onReset;
        this._scrubRetry = handlers.scrubRetry;

        this._requestID = 0;
        this._openRequests = {};
        this._availablePeripherals = {};
        this._connected = false;
        this._discoverTimeoutID = null;
        this._scrubDiscoveryAckTimer = null;
        this._scrubDiscoveryAttempt = 0;

        this._socket = runtime.getScratchLinkSocket('BLE');
        this._socket.setOnOpen(() => this.requestPeripheral());
        this._socket.setOnClose(() => this._handleDisconnectError());
        this._socket.setOnError(() => this._handleRequestError());
        this._socket.setHandleMessage(json => this._handleMessage(json));
        this._socket.open();
    }

    _emit (name, data) {
        const eventName = this._runtime.constructor && this._runtime.constructor[name];
        if (eventName) this._runtime.emit(eventName, data);
    }

    _sendMessage (json) {
        this._socket.sendMessage(json);
    }

    _sendRequest (method, params, id) {
        const request = {jsonrpc: '2.0', method: method, params: params};
        if (id !== null && typeof id !== 'undefined') request.id = id;
        this._sendMessage(request);
    }

    sendRemoteRequest (method, params) {
        const requestID = this._requestID++;
        const promise = new Promise((resolve, reject) => {
            this._openRequests[requestID] = {resolve: resolve, reject: reject};
        });
        this._sendRequest(method, params, requestID);
        return promise;
    }

    _handleMessage (json) {
        if (json.jsonrpc !== '2.0') return;
        if (Object.prototype.hasOwnProperty.call(json, 'method')) {
            const rawResult = this._didReceiveCall(json.method, json.params);
            if (json.id !== null && typeof json.id !== 'undefined') {
                Promise.resolve(rawResult).then(
                    result => this._sendResponse(json.id, result),
                    error => this._sendResponse(json.id, null, error));
            }
        } else {
            const openRequest = this._openRequests[json.id];
            delete this._openRequests[json.id];
            if (openRequest) {
                if (json.error) openRequest.reject(json.error);
                else openRequest.resolve(json.result);
            }
        }
    }

    _sendResponse (id, result, error) {
        const response = {jsonrpc: '2.0', id: id};
        if (error) response.error = error;
        else response.result = result || null;
        this._sendMessage(response);
    }

    _didReceiveCall (method, params) {
        switch (method) {
        case 'didDiscoverPeripheral':
            this._availablePeripherals[params.peripheralId] = params;
            this._emit('PERIPHERAL_LIST_UPDATE', this._availablePeripherals);
            if (this._discoverTimeoutID) {
                clearTimeout(this._discoverTimeoutID);
                this._discoverTimeoutID = null;
            }
            break;
        case 'userDidPickPeripheral':
            this._availablePeripherals[params.peripheralId] = params;
            this._emit('USER_PICKED_PERIPHERAL', this._availablePeripherals);
            if (this._discoverTimeoutID) {
                clearTimeout(this._discoverTimeoutID);
                this._discoverTimeoutID = null;
            }
            break;
        case 'userDidNotPickPeripheral':
            this._emit('PERIPHERAL_SCAN_TIMEOUT');
            if (this._discoverTimeoutID) {
                clearTimeout(this._discoverTimeoutID);
                this._discoverTimeoutID = null;
            }
            break;
        case 'characteristicDidChange':
            if (this._onMessage) this._onMessage(params.message);
            break;
        case 'ping':
            return 42;
        }
        return null;
    }

    requestPeripheral () {
        this._availablePeripherals = {};
        if (this._discoverTimeoutID) {
            clearTimeout(this._discoverTimeoutID);
            this._discoverTimeoutID = null;
        }
        if (this._scrubRetry) {
            this._scrubDiscoveryAttempt = 0;
            this._requestPeripheralWhenScrubIsReady();
            return;
        }
        this._discoverTimeoutID = setTimeout(() => this._handleDiscoverTimeout(), 15000);
        this.sendRemoteRequest('discover', this._peripheralOptions)
            .catch(() => this._handleRequestError());
    }

    _requestPeripheralWhenScrubIsReady () {
        const requestId = this._requestID;
        const request = this.sendRemoteRequest('discover', this._peripheralOptions);
        const attempt = this._scrubDiscoveryAttempt++;
        this._scrubDiscoveryAckTimer = setTimeout(() => {
            if (!this._openRequests[requestId]) return;
            delete this._openRequests[requestId];
            if (attempt + 1 < SCRUB_DISCOVERY_ACK_ATTEMPTS) {
                this._requestPeripheralWhenScrubIsReady();
            } else {
                this._handleRequestError(new Error('Scrub BLE session did not become ready'));
                this._handleDiscoverTimeout();
            }
        }, SCRUB_DISCOVERY_ACK_TIMEOUT_MS);
        request.then(() => {
            clearTimeout(this._scrubDiscoveryAckTimer);
            this._scrubDiscoveryAckTimer = null;
            this._discoverTimeoutID = setTimeout(() => this._handleDiscoverTimeout(), 15000);
        }).catch(() => {
            clearTimeout(this._scrubDiscoveryAckTimer);
            this._scrubDiscoveryAckTimer = null;
        });
    }

    connectPeripheral (id) {
        return this.sendRemoteRequest('connect', {peripheralId: id}).then(() => {
            this._connected = true;
            this._emit('PERIPHERAL_CONNECTED');
            if (this._onConnected) this._onConnected();
        }).catch(() => this._handleRequestError());
    }

    startNotifications () {
        return this.sendRemoteRequest('startNotifications', {
            serviceId: BLEUUID.service,
            characteristicId: BLEUUID.rxChar
        }).catch(e => this._handleDisconnectError(e));
    }

    write (messageBase64) {
        return this.sendRemoteRequest('write', {
            serviceId: BLEUUID.service,
            characteristicId: BLEUUID.txChar,
            message: messageBase64,
            encoding: 'base64',
            withResponse: false
        }).catch(e => this._handleDisconnectError(e));
    }

    disconnect () {
        this._connected = false;
        if (this._socket.isOpen()) this._socket.close();
        if (this._discoverTimeoutID) {
            clearTimeout(this._discoverTimeoutID);
            this._discoverTimeoutID = null;
        }
        if (this._scrubDiscoveryAckTimer) {
            clearTimeout(this._scrubDiscoveryAckTimer);
            this._scrubDiscoveryAckTimer = null;
        }
        this._emit('PERIPHERAL_DISCONNECTED');
    }

    isConnected () {
        return this._connected;
    }

    _handleDisconnectError () {
        if (!this._connected) return;
        this.disconnect();
        if (this._onReset) this._onReset();
        this._emit('PERIPHERAL_CONNECTION_LOST_ERROR', {
            message: 'Scratch lost connection to',
            extensionId: this._extensionId
        });
    }

    _handleRequestError () {
        this._emit('PERIPHERAL_REQUEST_ERROR', {
            message: 'Scratch lost connection to',
            extensionId: this._extensionId
        });
    }

    _handleDiscoverTimeout () {
        if (this._discoverTimeoutID) {
            clearTimeout(this._discoverTimeoutID);
            this._discoverTimeoutID = null;
        }
        this._emit('PERIPHERAL_SCAN_TIMEOUT');
    }
}

/**
 * Manage communication with the Maqueen firmware, over Web
 * Bluetooth or Scratch Link depending on the environment.
 */
class MaqueenPeripheral {

    constructor (runtime) {
        this._runtime = runtime;

        /**
         * The most recently received value for each sensor.
         * @type {Object.<string, number>}
         * @private
         */
        this._sensors = {
            buttonA: 0,
            buttonB: 0,
            ledMatrixState: new Uint8Array(5),
            lightLevel: 0,
            compassHeading: 0,
            magneticStrength: 0,
            accelerationX: 0,
            accelerationY: 0,
            accelerationZ: 0,
            analogValue: {},
            digitalValue: {},
            slot: [0, 0, 0, 0]
        };

        this.analogIn = [0, 1, 2];
        this.analogIn.forEach(pinIndex => {
            this._sensors.analogValue[pinIndex] = 0;
        });
        this.gpio = [
            0, 1, 2,
            8,
            13, 14, 15, 16
        ];
        this.gpio.forEach(pinIndex => {
            this._sensors.digitalValue[pinIndex] = 0;
        });

        this._device = null;
        this._server = null;
        this._session = null;
        this._writeChar = null;
        this._connected = false;
        this._writeQueue = Promise.resolve();

        this._onDisconnected = this._onDisconnected.bind(this);
        this._onFrame = this._onFrame.bind(this);
    }

    /**
     * @param {string} text - the text to display.
     * @return {Promise} - a Promise that resolves when writing to peripheral.
     */
    displayText (text) {
        const output = new Uint8Array(text.length);
        for (let i = 0; i < text.length; i++) {
            output[i] = text.charCodeAt(i);
        }
        return this.send(BLECommand.CMD_DISPLAY_TEXT, output);
    }

    /**
     * @param {Uint8Array} matrix - the matrix to display.
     * @return {Promise} - a Promise that resolves when writing to peripheral.
     */
    displayMatrix (matrix) {
        return this.send(BLECommand.CMD_DISPLAY_LED, matrix);
    }

    /**
     * @return {boolean} - the latest value received for the A button.
     */
    get buttonA () {
        return this._sensors.buttonA;
    }

    /**
     * @return {boolean} - the latest value received for the B button.
     */
    get buttonB () {
        return this._sensors.buttonB;
    }

    /**
     * @return {Uint8Array} - the current state of the 5x5 LED matrix.
     */
    get ledMatrixState () {
        return this._sensors.ledMatrixState;
    }

    /**
     * @return {number} - the latest value received for the amount of light falling on the LEDs.
     */
    get lightLevel () {
        return this._sensors.lightLevel;
    }

    /**
     * @return {number} - the angle (degrees) of heading direction from the north.
     */
    get compassHeading () {
        return this._sensors.compassHeading;
    }

    /**
     * @return {number} - the value of magnetic field strength [nano tesla].
     */
    get magneticStrength () {
        return this._sensors.magneticStrength;
    }

    /**
     * @return {number} - the value of gravitational acceleration [milli-g] for the X axis.
     */
    get accelerationX () {
        return 1000 * this._sensors.accelerationX / G;
    }

    /**
     * @return {number} - the value of gravitational acceleration [milli-g] for the Y axis.
     */
    get accelerationY () {
        return 1000 * this._sensors.accelerationY / G;
    }

    /**
     * @return {number} - the value of gravitational acceleration [milli-g] for the Z axis.
     */
    get accelerationZ () {
        return 1000 * this._sensors.accelerationZ / G;
    }

    /**
     * The accelerometer reports the gravity direction in the
     * micro:bit's frame: +Y down the face toward the edge
     * connector, +Z out of the face, and +X toward the left
     * as seen facing the board. The micro:bit stands upright
     * in the Maqueen with its face toward the front of the
     * car, so at rest gravity points along +Y and the front
     * of the car is +Z. Pitch and roll follow the Scratch
     * coordinate convention: the front of the car rising and
     * tilting to the right are positive.
     * @return {number} - pitch in degrees: positive when the front of the car rises.
     */
    get pitch () {
        const y = this._sensors.accelerationY;
        const z = this._sensors.accelerationZ;
        return Math.round(Math.atan2(-z, y) * 180 / Math.PI);
    }

    /**
     * @return {number} - roll in degrees: positive when the car tilts to the right.
     */
    get roll () {
        const x = this._sensors.accelerationX;
        const y = this._sensors.accelerationY;
        return Math.round(Math.atan2(-x, y) * 180 / Math.PI);
    }

    /**
     * Emit a peripheral lifecycle event on the runtime, using the
     * same event names and payloads as the vm's WebBLE io class.
     * @param {string} name - the Runtime static event name.
     * @param {object} [data] - the event payload, when the event has one.
     * @private
     */
    _emitPeripheralEvent (name, data) {
        if (!this._runtime || typeof this._runtime.emit !== 'function') return;
        const eventName = this._runtime.constructor && this._runtime.constructor[name];
        if (eventName) this._runtime.emit(eventName, data);
    }

    /**
     * Start scanning for the micro:bit. Called by the editor's
     * connection button (via the runtime) and by the connect block.
     * The transport is chosen per environment: Web Bluetooth where
     * the browser offers it (Chrome / Edge), otherwise Scratch Link
     * (the desktop Scratch Link app, or Scrub's ScratchLinkKit).
     */
    scan () {
        if (this.isConnected()) return;
        if (supportsWebBluetooth()) {
            this._scanWebBluetooth();
            return;
        }
        this._scanScratchLink();
    }

    /**
     * Scan with Web Bluetooth: ask the user to pick the device in
     * the browser chooser; the runtime then calls back connect()
     * with the chosen device id.
     * @private
     */
    _scanWebBluetooth () {
        if (!this._runtime || typeof this._runtime.connectPeripheral !== 'function') {
            this._emitPeripheralEvent('PERIPHERAL_REQUEST_ERROR', {
                message: 'Scratch lost connection to',
                extensionId: EXTENSION_ID
            });
            return;
        }
        navigator.bluetooth.requestDevice({
            filters: [{services: [BLEUUID.service]}]
        }).then(device => {
            this._device = device;
            this._device.addEventListener('gattserverdisconnected', this._onDisconnected);
            this._runtime.connectPeripheral(EXTENSION_ID, device.id);
        }).catch(() => {
            this._emitPeripheralEvent('PERIPHERAL_REQUEST_ERROR', {
                message: 'Scratch lost connection to',
                extensionId: EXTENSION_ID
            });
        });
    }

    /**
     * Scan with Scratch Link: open a BLE session (its constructor
     * opens the socket, which starts discovery when ready) and let
     * the editor's connection UI list the discovered peripherals.
     * In Scrub, the socket comes from the injected ScratchLinkKit
     * class, reached through an isolated runtime facade — the same
     * arrangement as the Root extension.
     * @private
     */
    _scanScratchLink () {
        if (this._session) {
            this._session.disconnect();
            this._session = null;
        }
        const runtime = this._runtime;
        const ScrubSocket = getScrubSocketClass();
        let sessionRuntime = runtime;
        if (ScrubSocket) {
            if (!runtime) {
                this._emitPeripheralEvent('PERIPHERAL_REQUEST_ERROR', {
                    message: 'Scratch lost connection to',
                    extensionId: EXTENSION_ID
                });
                return;
            }
            sessionRuntime = {
                constructor: runtime.constructor,
                emit: typeof runtime.emit === 'function' ? runtime.emit.bind(runtime) : () => {},
                getScratchLinkSocket: type => new ScrubSocket(type)
            };
        } else if (!runtime || typeof runtime.getScratchLinkSocket !== 'function') {
            this._emitPeripheralEvent('PERIPHERAL_REQUEST_ERROR', {
                message: 'Scratch lost connection to',
                extensionId: EXTENSION_ID
            });
            return;
        }
        try {
            this._session = new ScratchLinkSession(sessionRuntime, {
                scrubRetry: Boolean(ScrubSocket),
                onConnected: () => {
                    if (this._session) this._session.startNotifications();
                },
                onMessage: base64 => this._onBytes(base64ToBytes(base64)),
                onReset: () => {
                    this._session = null;
                }
            });
        } catch (e) {
            this._session = null;
            this._emitPeripheralEvent('PERIPHERAL_REQUEST_ERROR', {
                message: 'Scratch lost connection to',
                extensionId: EXTENSION_ID
            });
        }
    }

    /**
     * Connect to the device chosen in scan(). Called by the runtime.
     * @param {string} id - the peripheral id chosen by the user.
     * @return {Promise} - a Promise that resolves when the connection is ready.
     */
    connect (id) {
        if (this._session) {
            this._session.connectPeripheral(id);
            return Promise.resolve();
        }
        return this._connectWebBluetooth();
    }

    /**
     * Connect the Web Bluetooth device chosen in scan().
     * @return {Promise} - a Promise that resolves when the connection is ready.
     * @private
     */
    async _connectWebBluetooth () {
        if (!this._device) {
            this._emitPeripheralEvent('PERIPHERAL_REQUEST_ERROR', {
                message: 'Scratch lost connection to',
                extensionId: EXTENSION_ID
            });
            return;
        }
        try {
            this._server = await this._device.gatt.connect();
            this._connected = true;
            this._emitPeripheralEvent('PERIPHERAL_CONNECTED');
            const service = await this._server.getPrimaryService(BLEUUID.service);
            const notifyChar = await service.getCharacteristic(BLEUUID.rxChar);
            this._writeChar = await service.getCharacteristic(BLEUUID.txChar);
            await notifyChar.startNotifications();
            notifyChar.addEventListener('characteristicvaluechanged', this._onFrame);
        } catch (e) {
            this._connected = false;
            this._server = null;
            this._writeChar = null;
            this._emitPeripheralEvent('PERIPHERAL_REQUEST_ERROR', {
                message: 'Scratch lost connection to',
                extensionId: EXTENSION_ID
            });
        }
    }

    /**
     * Disconnect from the micro:bit. Called by the editor's
     * connection button (via the runtime) and by the disconnect block.
     */
    disconnect () {
        if (this._session) {
            const session = this._session;
            this._session = null;
            this._connected = false;
            session.disconnect();
            return;
        }
        if (this._server) {
            const server = this._server;
            this._server = null;
            server.disconnect();
        }
        this._connected = false;
        this._writeChar = null;
        this._emitPeripheralEvent('PERIPHERAL_DISCONNECTED');
    }

    _onDisconnected () {
        if (!this._connected && !this._server) return;
        this.disconnect();
        this._emitPeripheralEvent('PERIPHERAL_CONNECTION_LOST_ERROR', {
            message: 'Scratch lost connection to',
            extensionId: EXTENSION_ID
        });
    }

    /**
     * Return true if connected to the micro:bit.
     * @return {boolean} - whether the micro:bit is connected.
     */
    isConnected () {
        if (this._session) return this._session.isConnected();
        return Boolean(this._server && this._server.connected);
    }

    /**
     * Send a message to the peripheral.
     * Writes are serialized through a queue so command blocks do not
     * overtake each other.
     * @param {number} command - the BLE command hex.
     * @param {Uint8Array} message - the message to write.
     * @return {Promise} - a Promise that resolves when the write has been queued and sent.
     */
    send (command, message) {
        if (!this.isConnected()) return Promise.resolve();
        const output = new Uint8Array(message.length + 1);
        output[0] = command; // attach command to beginning of message
        output.set(message, 1);
        if (this._session) {
            const session = this._session;
            this._writeQueue = this._writeQueue
                .then(() => session.write(bytesToBase64(output)))
                .catch(() => {});
            return this._writeQueue;
        }
        if (!this._writeChar) return Promise.resolve();
        const writeChar = this._writeChar;
        this._writeQueue = this._writeQueue
            .then(() => writeChar.writeValueWithoutResponse(output))
            .catch(() => {});
        return this._writeQueue;
    }

    /**
     * Process the sensor data from a Web Bluetooth notification.
     * @param {Event} event - the characteristicvaluechanged event.
     * @private
     */
    _onFrame (event) {
        const value = event.target.value;
        this._onBytes(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
    }

    /**
     * Process one 20-byte sensor frame from the firmware, whichever
     * transport delivered it.
     * @param {Uint8Array} data - the frame bytes.
     * @private
     */
    _onBytes (data) {
        if (data.length < 20) return;

        this._sensors.buttonA = data[4];
        this._sensors.buttonB = data[5];

        const dataView = new DataView(data.buffer, data.byteOffset, data.byteLength);
        if (data[19] === 0x01) {
            this._sensors.analogValue[this.analogIn[0]] = dataView.getUint16(10, true);
            this._sensors.analogValue[this.analogIn[1]] = dataView.getUint16(12, true);
            this._sensors.analogValue[this.analogIn[2]] = dataView.getUint16(14, true);
            this._sensors.compassHeading = dataView.getUint16(16, true);
            this._sensors.lightLevel = dataView.getUint8(18);
        }
        if (data[19] === 0x02) {
            this._sensors.slot[0] = dataView.getInt16(10, true);
            this._sensors.slot[1] = dataView.getInt16(12, true);
            this._sensors.slot[2] = dataView.getInt16(14, true);
            this._sensors.slot[3] = dataView.getInt16(16, true);
            const gpioData = dataView.getUint8(18);
            for (let i = 0; i < this.gpio.length; i++) {
                this._sensors.digitalValue[this.gpio[i]] = (gpioData >> i) & 1;
            }
        }
        if (data[19] === 0x03) {
            this._sensors.magneticStrength = dataView.getUint16(10, true);
            this._sensors.accelerationX = dataView.getInt16(12, true);
            this._sensors.accelerationY = dataView.getInt16(14, true);
            this._sensors.accelerationZ = dataView.getInt16(16, true);
        }
    }

    /**
     * Return the value of the slot.
     * @param {number} index - the slot index.
     * @return {number} - the latest value received for the slot.
     */
    getSlotValue (index) {
        return this._sensors.slot[index];
    }

    setSlotValue (slotIndex, slotValue) {
        const dataView = new DataView(new ArrayBuffer(2));
        dataView.setInt16(0, slotValue, true);
        const sent = this.send(BLECommand.CMD_SLOT_VALUE,
            new Uint8Array([
                slotIndex,
                dataView.getUint8(0),
                dataView.getUint8(1)]));
        this._sensors.slot[slotIndex] = slotValue;
        return sent;
    }

    /**
     * Send the Maqueen Lite V5 headlight colors as command slot 2:
     * the left color code in the low byte, the right one in the high
     * byte. This bypasses setSlotValue on purpose, because the
     * received slot 2 value carries the distance reading and must
     * not be overwritten locally.
     * @param {number} leftColor - chassis color code of the left headlight.
     * @param {number} rightColor - chassis color code of the right headlight.
     * @return {Promise} - a Promise that resolves when the write has been sent.
     */
    setV5HeadlightColors (leftColor, rightColor) {
        const dataView = new DataView(new ArrayBuffer(2));
        dataView.setInt16(0, leftColor + (rightColor << 8), true);
        return this.send(BLECommand.CMD_SLOT_VALUE,
            new Uint8Array([
                2,
                dataView.getUint8(0),
                dataView.getUint8(1)]));
    }

    /**
     * Send the bottom WS2812 lamp colors (command 0x83):
     * 4 lamps x RGB bytes. Both chassis generations carry the
     * same 4-lamp strip on P15.
     * @param {Array<Array<number>>} colors - the [r, g, b] values of the 4 lamps.
     * @return {Promise} - a Promise that resolves when the write has been sent.
     */
    setUnderglowColors (colors) {
        const bytes = new Uint8Array(12);
        for (let i = 0; i < 4; i++) {
            const rgb = colors[i] || [0, 0, 0];
            bytes[3 * i] = rgb[0];
            bytes[3 * i + 1] = rgb[1];
            bytes[3 * i + 2] = rgb[2];
        }
        return this.send(BLECommand.CMD_UNDERGLOW, bytes);
    }

    /**
     * Play a tone on the chassis buzzer (command 0x85): the
     * buzzer is wired to P0, and the firmware plays the tone on
     * its own fiber. A frequency of 0 stops the current tone.
     * @param {number} frequency - the frequency in Hz (0-8000).
     * @param {number} duration - the duration in ms (0-30000).
     * @return {Promise} - a Promise that resolves when the write has been sent.
     */
    playTone (frequency, duration) {
        const freq = Math.max(0, Math.min(Math.round(frequency) || 0, 8000));
        const ms = Math.max(0, Math.min(Math.round(duration) || 0, 30000));
        const bytes = new Uint8Array([freq & 0xff, (freq >> 8) & 0xff, ms & 0xff, (ms >> 8) & 0xff]);
        return this.send(BLECommand.CMD_TONE, bytes);
    }
}

/**
 * Enum for micro:bit buttons.
 * @readonly
 * @enum {string}
 */
const MicroBitButtons = {
    A: 'A',
    B: 'B',
    ANY: 'any'
};

/**
 * Enum for axis menu options.
 * @readonly
 * @enum {string}
 */
const AxisValues = {
    X: 'x',
    Y: 'y',
    Z: 'z'
};

const LEDState = {
    ON: 'on',
    OFF: 'off'
};

/**
 * Enum for Maqueen Lite V5 headlight colors. The values are the
 * color codes of the V5 chassis chip (1-7 colors, 8 = off).
 * @readonly
 * @enum {string}
 */
const HeadlightColor = {
    RED: '1',
    GREEN: '2',
    YELLOW: '3',
    BLUE: '4',
    PURPLE: '5',
    CYAN: '6',
    WHITE: '7',
    OFF: '8'
};

/**
 * Scratch 3.0 blocks to interact with a Maqueen peripheral.
 */
class Scratch2MaqueenBlocks {

    static set formatMessage (formatter) {
        formatMessage = formatter;
        if (formatMessage) setupTranslations();
    }

    /**
     * @return {string} - the name of this extension.
     */
    static get EXTENSION_NAME () {
        return formatMessage({
            id: 'scratch2maqueen.name',
            default: 'Scratch2Maqueen',
            description: 'extension name'
        });
    }

    /**
     * @return {string} - the ID of this extension.
     */
    static get EXTENSION_ID () {
        return EXTENSION_ID;
    }

    static get extensionURL () {
        return extensionURL;
    }

    static set extensionURL (url) {
        extensionURL = url;
    }

    /**
     * @return {array} - text and values for each buttons menu element
     */
    get BUTTONS_MENU () {
        return [
            {
                text: 'A',
                value: MicroBitButtons.A
            },
            {
                text: 'B',
                value: MicroBitButtons.B
            },
            {
                text: formatMessage({
                    id: 'microbit.buttonsMenu.any',
                    default: 'any',
                    description: 'label for "any" element in button picker for micro:bit extension'
                }),
                value: MicroBitButtons.ANY
            }
        ];
    }

    /**
     * @return {array} - text and values for LED state menu element
     */
    get LED_STATE_MENU () {
        return [
            {
                text: formatMessage({
                    id: 'scratch2maqueen.ledStateMenu.on',
                    default: 'on',
                    description: 'label for on element in LED state picker'
                }),
                value: LEDState.ON
            },
            {
                text: formatMessage({
                    id: 'scratch2maqueen.ledStateMenu.off',
                    default: 'off',
                    description: 'label for off element in LED state picker'
                }),
                value: LEDState.OFF
            }
        ];
    }

    /**
     * @return {array} - text and values for each headlight color menu element
     */
    get UNDERGLOW_LED_MENU () {
        return [
            {
                text: '1',
                value: '1'
            },
            {
                text: '2',
                value: '2'
            },
            {
                text: '3',
                value: '3'
            },
            {
                text: '4',
                value: '4'
            }
        ];
    }

    get HEADLIGHT_COLOR_MENU () {
        return [
            {
                text: formatMessage({
                    id: 'scratch2maqueen.headlightColorMenu.red',
                    default: 'red',
                    description: 'label for red element in headlight color picker'
                }),
                value: HeadlightColor.RED
            },
            {
                text: formatMessage({
                    id: 'scratch2maqueen.headlightColorMenu.green',
                    default: 'green',
                    description: 'label for green element in headlight color picker'
                }),
                value: HeadlightColor.GREEN
            },
            {
                text: formatMessage({
                    id: 'scratch2maqueen.headlightColorMenu.yellow',
                    default: 'yellow',
                    description: 'label for yellow element in headlight color picker'
                }),
                value: HeadlightColor.YELLOW
            },
            {
                text: formatMessage({
                    id: 'scratch2maqueen.headlightColorMenu.blue',
                    default: 'blue',
                    description: 'label for blue element in headlight color picker'
                }),
                value: HeadlightColor.BLUE
            },
            {
                text: formatMessage({
                    id: 'scratch2maqueen.headlightColorMenu.purple',
                    default: 'purple',
                    description: 'label for purple element in headlight color picker'
                }),
                value: HeadlightColor.PURPLE
            },
            {
                text: formatMessage({
                    id: 'scratch2maqueen.headlightColorMenu.cyan',
                    default: 'cyan',
                    description: 'label for cyan element in headlight color picker'
                }),
                value: HeadlightColor.CYAN
            },
            {
                text: formatMessage({
                    id: 'scratch2maqueen.headlightColorMenu.white',
                    default: 'white',
                    description: 'label for white element in headlight color picker'
                }),
                value: HeadlightColor.WHITE
            },
            {
                text: formatMessage({
                    id: 'scratch2maqueen.headlightColorMenu.off',
                    default: 'off',
                    description: 'label for off element in headlight color picker'
                }),
                value: HeadlightColor.OFF
            }
        ];
    }

    get AXIS_MENU () {
        return [
            {
                text: 'x',
                value: AxisValues.X
            },
            {
                text: 'y',
                value: AxisValues.Y
            },
            {
                text: 'z',
                value: AxisValues.Z
            }
        ];
    }

    get NOTE_MENU () {
        // Note names for the menu-style note picker: two octaves
        // plus the top C, labelled in solfege with the scientific
        // name alongside. Values are MIDI note numbers as strings.
        const solfege = ['ド', 'ド♯', 'レ', 'レ♯', 'ミ', 'ファ', 'ファ♯', 'ソ', 'ソ♯', 'ラ', 'ラ♯', 'シ'];
        const letters = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
        const items = [];
        for (let note = 48; note <= 72; note++) {
            const index = note % 12;
            const octave = Math.floor(note / 12) - 1;
            items.push({
                text: `${solfege[index]} (${letters[index]}${octave})`,
                value: String(note)
            });
        }
        return items;
    }

    /**
     * Construct a set of Maqueen blocks.
     * @param {Runtime} runtime - the Scratch 3.0 runtime.
     */
    constructor (runtime) {
        /**
         * The Scratch 3.0 runtime.
         * @type {Runtime}
         */
        this.runtime = runtime;
        if (runtime && runtime.formatMessage) formatMessage = runtime.formatMessage;

        // Create a new Maqueen peripheral instance and register it
        // with the runtime, so the editor shows the connection
        // (status) button for this extension.
        this._peripheral = new MaqueenPeripheral(runtime);
        if (runtime && typeof runtime.registerPeripheralExtension === 'function') {
            runtime.registerPeripheralExtension(EXTENSION_ID, this._peripheral);
        }

        // Piano-picker previews: the editor emits PLAY_NOTE when a
        // key is pressed in the note field, and extensions are
        // expected to sound the pitch themselves (the iRobot Root
        // extension does the same). Without this, key presses in
        // the picker stay silent.
        this._playNoteForPicker = this._playNoteForPicker.bind(this);
        if (runtime && typeof runtime.on === 'function') {
            runtime.on('PLAY_NOTE', this._playNoteForPicker);
        }

        // Bumped on STOP_ALL so wait blocks can end their polling
        // instead of leaving timers behind after a stop.
        this._waitGeneration = 0;
        if (runtime && typeof runtime.on === 'function') {
            runtime.on('STOP_ALL', () => {
                this._waitGeneration++;
            });
        }

        // Headlight colors chosen with the V5-only blocks. 0 means
        // that side has not received a color command yet, so the
        // firmware keeps the legacy LED on/off behavior for it.
        this._v5HeadlightColors = {left: 0, right: 0};
        this._underglowColors = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
        this._rainbowTimer = null;
        this._rainbowPhase = 0;
    }

    /**
     * @returns {object} metadata for this extension and its blocks.
     */
    getInfo () {
        setupTranslations();
        return {
            id: Scratch2MaqueenBlocks.EXTENSION_ID,
            name: Scratch2MaqueenBlocks.EXTENSION_NAME,
            extensionURL: Scratch2MaqueenBlocks.extensionURL,
            blockIconURI: blockIconURI,
            showStatusButton: true,
            blocks: [
                {
                    opcode: 'connect',
                    text: formatMessage({
                        id: 'scratch2maqueen.connect',
                        default: 'connect to Maqueen',
                        description: 'connect to Maqueen over Web Bluetooth'
                    }),
                    blockType: BlockType.COMMAND
                },
                {
                    opcode: 'disconnect',
                    text: formatMessage({
                        id: 'scratch2maqueen.disconnect',
                        default: 'disconnect from Maqueen',
                        description: 'disconnect from Maqueen'
                    }),
                    blockType: BlockType.COMMAND
                },
                {
                    opcode: 'isConnected',
                    text: formatMessage({
                        id: 'scratch2maqueen.isConnected',
                        default: 'connected to Maqueen?',
                        description: 'is the Maqueen connected?'
                    }),
                    blockType: BlockType.BOOLEAN
                },
                '---',
                {
                    opcode: 'leftMotorSpeed',
                    text: formatMessage({
                        id: 'scratch2maqueen.leftMotorSpeed',
                        default: 'Set left motor speed to [VALUE] (-255 - 255)',
                        description: 'set left motor speed'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        VALUE: {
                            type: ArgumentType.NUMBER,
                            defaultValue: 0
                        }
                    }
                },
                {
                    opcode: 'rightMotorSpeed',
                    text: formatMessage({
                        id: 'scratch2maqueen.rightMotorSpeed',
                        default: 'Set right motor speed to [VALUE] (-255 - 255)',
                        description: 'set right motor speed'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        VALUE: {
                            type: ArgumentType.NUMBER,
                            defaultValue: 0
                        }
                    }
                },
                {
                    opcode: 'getDistance',
                    text: formatMessage({
                        id: 'scratch2maqueen.getDistance',
                        default: 'Distance to obstacles ahead(cm)',
                        description: 'distance to obstacles ahead(cm)'
                    }),
                    blockType: BlockType.REPORTER
                },
                {
                    opcode: 'waitUntilDistanceBelow',
                    text: formatMessage({
                        id: 'scratch2maqueen.waitUntilDistanceBelow',
                        default: 'Wait until the obstacle ahead is within [DIST] cm',
                        description: 'wait until the distance to the obstacle ahead is DIST cm or less'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        DIST: {
                            type: ArgumentType.NUMBER,
                            defaultValue: 10
                        }
                    }
                },
                {
                    opcode: 'getPatrolLeft',
                    text: formatMessage({
                        id: 'scratch2maqueen.getPatrolLeft',
                        default: 'Patrol Left',
                        description: 'value of patrol left'
                    }),
                    blockType: BlockType.REPORTER
                },
                {
                    opcode: 'getPatrolRight',
                    text: formatMessage({
                        id: 'scratch2maqueen.getPatrolRight',
                        default: 'Patrol Right',
                        description: 'value of patrol right'
                    }),
                    blockType: BlockType.REPORTER
                },
                {
                    opcode: 'ledLeft',
                    text: formatMessage({
                        id: 'scratch2maqueen.ledLeft',
                        default: 'Turn left LED [LED_STATE]',
                        description: 'turn left LED on/off'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        LED_STATE: {
                            type: ArgumentType.STRING,
                            menu: 'ledState',
                            defaultValue: LEDState.ON
                        }
                    }
                },
                {
                    opcode: 'ledRight',
                    text: formatMessage({
                        id: 'scratch2maqueen.ledRight',
                        default: 'Turn right LED [LED_STATE]',
                        description: 'turn right LED on/off'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        LED_STATE: {
                            type: ArgumentType.STRING,
                            menu: 'ledState',
                            defaultValue: LEDState.ON
                        }
                    }
                },
                '---',
                {
                    opcode: 'v5HeadlightLeft',
                    text: formatMessage({
                        id: 'scratch2maqueen.v5HeadlightLeft',
                        default: '[V5 only] Set left headlight color to [COLOR]',
                        description: 'set left headlight color (Maqueen Lite V5 only)'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        COLOR: {
                            type: ArgumentType.STRING,
                            menu: 'headlightColor',
                            acceptReporters: true,
                            defaultValue: HeadlightColor.WHITE
                        }
                    }
                },
                {
                    opcode: 'v5HeadlightRight',
                    text: formatMessage({
                        id: 'scratch2maqueen.v5HeadlightRight',
                        default: '[V5 only] Set right headlight color to [COLOR]',
                        description: 'set right headlight color (Maqueen Lite V5 only)'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        COLOR: {
                            type: ArgumentType.STRING,
                            menu: 'headlightColor',
                            acceptReporters: true,
                            defaultValue: HeadlightColor.WHITE
                        }
                    }
                },
                '---',
                {
                    opcode: 'underglowAll',
                    text: formatMessage({
                        id: 'scratch2maqueen.underglowAll',
                        default: 'Set bottom lights color to [COLOR]',
                        description: 'set the color of all the bottom lights (WS2812)'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        COLOR: {
                            type: ArgumentType.COLOR,
                            defaultValue: '#ff0000'
                        }
                    }
                },
                {
                    opcode: 'underglowOne',
                    text: formatMessage({
                        id: 'scratch2maqueen.underglowOne',
                        default: 'Set bottom light [LED] color to [COLOR]',
                        description: 'set the color of one of the bottom lights (WS2812)'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        LED: {
                            type: ArgumentType.STRING,
                            menu: 'underglowLed',
                            defaultValue: '1'
                        },
                        COLOR: {
                            type: ArgumentType.COLOR,
                            defaultValue: '#ff0000'
                        }
                    }
                },
                {
                    opcode: 'underglowRainbow',
                    text: formatMessage({
                        id: 'scratch2maqueen.underglowRainbow',
                        default: 'Flow rainbow colors on bottom lights',
                        description: 'animate the bottom lights (WS2812) with flowing rainbow colors'
                    }),
                    blockType: BlockType.COMMAND
                },
                {
                    opcode: 'underglowOff',
                    text: formatMessage({
                        id: 'scratch2maqueen.underglowOff',
                        default: 'Turn off bottom lights',
                        description: 'turn off all the bottom lights (WS2812)'
                    }),
                    blockType: BlockType.COMMAND
                },
                {
                    opcode: 'playBuzzerTone',
                    text: formatMessage({
                        id: 'scratch2maqueen.playBuzzerTone',
                        default: 'Play buzzer tone [FREQ] Hz for [MS] ms',
                        description: 'play a tone on the buzzer under the chassis (P0)'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        FREQ: {
                            type: ArgumentType.NUMBER,
                            defaultValue: 440
                        },
                        MS: {
                            type: ArgumentType.NUMBER,
                            defaultValue: 500
                        }
                    }
                },
                {
                    opcode: 'playBuzzerNote',
                    text: formatMessage({
                        id: 'scratch2maqueen.playBuzzerNote',
                        default: 'Play buzzer note [NOTE] for [MS] ms',
                        description: 'play a note on the buzzer under the chassis (P0)'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        NOTE: {
                            // ArgumentType.NOTE, written as a literal:
                            // some hosts hand loaded extensions a partial
                            // ArgumentType table without NOTE, which would
                            // silently degrade this to a number input and
                            // lose the piano picker (seen in Scrub).
                            type: 'note',
                            defaultValue: 60
                        },
                        MS: {
                            type: ArgumentType.NUMBER,
                            defaultValue: 500
                        }
                    }
                },
                {
                    opcode: 'playBuzzerNoteMenu',
                    text: formatMessage({
                        id: 'scratch2maqueen.playBuzzerNoteMenu',
                        default: 'Play buzzer note [NOTE_MENU] for [MS] ms',
                        description: 'play a note chosen from a menu on the buzzer under the chassis (P0)'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        NOTE_MENU: {
                            type: ArgumentType.STRING,
                            menu: 'noteName',
                            defaultValue: '60'
                        },
                        MS: {
                            type: ArgumentType.NUMBER,
                            defaultValue: 500
                        }
                    }
                },
                {
                    opcode: 'stopBuzzer',
                    text: formatMessage({
                        id: 'scratch2maqueen.stopBuzzer',
                        default: 'Stop buzzer',
                        description: 'stop the buzzer under the chassis'
                    }),
                    blockType: BlockType.COMMAND
                },
                '---',
                {
                    opcode: 'whenButtonPressed',
                    text: formatMessage({
                        id: 'microbit.whenButtonPressed',
                        default: 'when [BTN] button pressed',
                        description: 'when the selected button on the micro:bit is pressed'
                    }),
                    blockType: BlockType.HAT,
                    arguments: {
                        BTN: {
                            type: ArgumentType.STRING,
                            menu: 'buttons',
                            defaultValue: MicroBitButtons.A
                        }
                    }
                },
                {
                    opcode: 'isButtonPressed',
                    text: formatMessage({
                        id: 'microbit.isButtonPressed',
                        default: '[BTN] button pressed?',
                        description: 'is the selected button on the micro:bit pressed?'
                    }),
                    blockType: BlockType.BOOLEAN,
                    arguments: {
                        BTN: {
                            type: ArgumentType.STRING,
                            menu: 'buttons',
                            defaultValue: MicroBitButtons.A
                        }
                    }
                },
                '---',
                {
                    opcode: 'displaySymbol',
                    text: formatMessage({
                        id: 'microbit.displaySymbol',
                        default: 'display [MATRIX]',
                        description: 'display a pattern on the micro:bit display'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        MATRIX: {
                            type: ArgumentType.MATRIX,
                            defaultValue: '0101010101100010101000100'
                        }
                    }
                },
                {
                    opcode: 'displayText',
                    text: formatMessage({
                        id: 'microbit.displayText',
                        default: 'display text [TEXT]',
                        description: 'display text on the micro:bit display'
                    }),
                    blockType: BlockType.COMMAND,
                    arguments: {
                        TEXT: {
                            type: ArgumentType.STRING,
                            defaultValue: 'Hello!'
                        }
                    }
                },
                {
                    opcode: 'displayClear',
                    text: formatMessage({
                        id: 'microbit.clearDisplay',
                        default: 'clear display',
                        description: 'display nothing on the micro:bit display'
                    }),
                    blockType: BlockType.COMMAND
                },
                '---',
                {
                    opcode: 'getLightLevel',
                    text: formatMessage({
                        id: 'scratch2maqueen.lightLevel',
                        default: 'light intensity',
                        description: 'how much the amount of light falling on the LEDs on micro:bit'
                    }),
                    blockType: BlockType.REPORTER
                },
                {
                    opcode: 'getCompassHeading',
                    text: formatMessage({
                        id: 'scratch2maqueen.compassHeading',
                        default: 'angle with the North',
                        description: 'angle from the North to the micro:bit heading direction'
                    }),
                    blockType: BlockType.REPORTER
                },
                {
                    opcode: 'getMagneticStrength',
                    text: formatMessage({
                        id: 'scratch2maqueen.magneticForce',
                        default: 'magnetic force',
                        description: 'value of magnetic field strength (nano tesla)'
                    }),
                    blockType: BlockType.REPORTER
                },
                {
                    opcode: 'getAcceleration',
                    text: formatMessage({
                        id: 'scratch2maqueen.acceleration',
                        default: 'acceleration [AXIS]',
                        description: 'value of acceleration on the axis (milli-g)'
                    }),
                    blockType: BlockType.REPORTER,
                    arguments: {
                        AXIS: {
                            type: ArgumentType.STRING,
                            menu: 'axis',
                            defaultValue: AxisValues.X
                        }
                    }
                },
                {
                    opcode: 'getPitch',
                    text: formatMessage({
                        id: 'scratch2maqueen.pitch',
                        default: 'pitch',
                        description: 'pitch angle of the car in degrees (front up is positive)'
                    }),
                    blockType: BlockType.REPORTER
                },
                {
                    opcode: 'getRoll',
                    text: formatMessage({
                        id: 'scratch2maqueen.roll',
                        default: 'roll',
                        description: 'roll angle of the car in degrees (tilting right is positive)'
                    }),
                    blockType: BlockType.REPORTER
                }
            ],
            menus: {
                buttons: {
                    acceptReporters: true,
                    items: this.BUTTONS_MENU
                },
                ledState: {
                    acceptReporters: true,
                    items: this.LED_STATE_MENU
                },
                headlightColor: {
                    acceptReporters: true,
                    items: this.HEADLIGHT_COLOR_MENU
                },
                underglowLed: {
                    acceptReporters: true,
                    items: this.UNDERGLOW_LED_MENU
                },
                axis: {
                    acceptReporters: true,
                    items: this.AXIS_MENU
                },
                noteName: {
                    acceptReporters: true,
                    items: this.NOTE_MENU
                }
            }
        };
    }

    connect () {
        this._peripheral.scan();
    }

    disconnect () {
        this._peripheral.disconnect();
    }

    isConnected () {
        return this._peripheral.isConnected();
    }

    /**
     * Test whether the A or B button is pressed
     * @param {object} args - the block's arguments.
     * @return {boolean} - true if the button is pressed.
     */
    whenButtonPressed (args) {
        if (args.BTN === 'any') {
            return this._peripheral.buttonA | this._peripheral.buttonB;
        } else if (args.BTN === 'A') {
            return this._peripheral.buttonA;
        } else if (args.BTN === 'B') {
            return this._peripheral.buttonB;
        }
        return false;
    }

    /**
     * Test whether the A or B button is pressed
     * @param {object} args - the block's arguments.
     * @return {boolean} - true if the button is pressed.
     */
    isButtonPressed (args) {
        if (args.BTN === 'any') {
            return (this._peripheral.buttonA | this._peripheral.buttonB) !== 0;
        } else if (args.BTN === 'A') {
            return this._peripheral.buttonA !== 0;
        } else if (args.BTN === 'B') {
            return this._peripheral.buttonB !== 0;
        }
        return false;
    }

    /**
     * Display a predefined symbol on the 5x5 LED matrix.
     * @param {object} args - the block's arguments.
     * @return {Promise} - a Promise that resolves after a tick.
     */
    displaySymbol (args) {
        const symbol = String(args.MATRIX).replace(/\s/g, '');
        const reducer = (accumulator, c, index) => {
            const value = (c === '0') ? accumulator : accumulator + Math.pow(2, index);
            return value;
        };
        const hex = symbol.split('').reduce(reducer, 0);
        if (hex !== null) {
            this._peripheral.ledMatrixState[0] = hex & 0x1F;
            this._peripheral.ledMatrixState[1] = (hex >> 5) & 0x1F;
            this._peripheral.ledMatrixState[2] = (hex >> 10) & 0x1F;
            this._peripheral.ledMatrixState[3] = (hex >> 15) & 0x1F;
            this._peripheral.ledMatrixState[4] = (hex >> 20) & 0x1F;
            this._peripheral.displayMatrix(this._peripheral.ledMatrixState);
        }

        return new Promise(resolve => {
            setTimeout(() => {
                resolve();
            }, BLESendInterval);
        });
    }

    /**
     * Display text on the 5x5 LED matrix.
     * @param {object} args - the block's arguments.
     * @return {Promise} - a Promise that resolves after the text is done printing.
     */
    displayText (args) {
        const text = String(args.TEXT).substring(0, 19);
        if (text.length > 0) this._peripheral.displayText(text);
        const yieldDelay = 120 * ((6 * text.length) + 6);

        return new Promise(resolve => {
            setTimeout(() => {
                resolve();
            }, yieldDelay);
        });
    }

    /**
     * Turn all 5x5 matrix LEDs off.
     * @return {Promise} - a Promise that resolves after a tick.
     */
    displayClear () {
        for (let i = 0; i < 5; i++) {
            this._peripheral.ledMatrixState[i] = 0;
        }
        this._peripheral.displayMatrix(this._peripheral.ledMatrixState);

        return new Promise(resolve => {
            setTimeout(() => {
                resolve();
            }, BLESendInterval);
        });
    }

    /**
     * Return amount of light on the LEDs.
     * @return {number} - the level of light amount (0 - 255).
     */
    getLightLevel () {
        return this._peripheral.lightLevel;
    }

    /**
     * Return angle from the north to the micro:bit heading direction.
     * @return {number} - the angle from the micro:bit heading direction (0 - 355 degrees).
     */
    getCompassHeading () {
        return this._peripheral.compassHeading;
    }

    leftMotorSpeed (args) {
        const slotValue = parseInt(args.VALUE, 10);
        if (isNaN(slotValue)) return;
        return this._peripheral.setSlotValue(0, slotValue);
    }

    rightMotorSpeed (args) {
        const slotValue = parseInt(args.VALUE, 10);
        if (isNaN(slotValue)) return;
        return this._peripheral.setSlotValue(1, slotValue);
    }

    getDistance () {
        return this._peripheral.getSlotValue(2);
    }

    waitUntilDistanceBelow (args) {
        const threshold = Number(args.DIST);
        if (isNaN(threshold)) return Promise.resolve();
        const generation = this._waitGeneration;
        return new Promise(resolve => {
            const check = () => {
                const distance = this.getDistance();
                // A distance of 0 means "no echo", i.e. nothing
                // ahead within range, so it never ends the wait.
                // Also end the wait when the project is stopped,
                // so no polling timers are left behind.
                if (generation !== this._waitGeneration || (distance > 0 && distance <= threshold)) {
                    resolve();
                } else {
                    setTimeout(check, 50);
                }
            };
            check();
        });
    }

    getPatrolLeft () {
        let slotValue = this._peripheral.getSlotValue(3);
        let bools = this.splitToBools(slotValue);
        return bools[2];
    }

    getPatrolRight () {
        let slotValue = this._peripheral.getSlotValue(3);
        let bools = this.splitToBools(slotValue);
        return bools[3];
    }

    ledLeft (args) {
        let slotValue = this._peripheral.getSlotValue(3);
        let bools = this.splitToBools(slotValue);
        if (args.LED_STATE == LEDState.ON) {
          bools[0] = 1;
        } else {
          bools[0] = 0;
        }
        return this._peripheral.setSlotValue(3, this.joinBools(bools));
    }

    ledRight (args) {
        let slotValue = this._peripheral.getSlotValue(3);
        let bools = this.splitToBools(slotValue);
        if (args.LED_STATE == LEDState.ON) {
          bools[1] = 1;
        } else {
          bools[1] = 0;
        }
        return this._peripheral.setSlotValue(3, this.joinBools(bools));
    }

    v5HeadlightLeft (args) {
        this._v5HeadlightColors.left = parseInt(args.COLOR, 10);
        return this._peripheral.setV5HeadlightColors(
            this._v5HeadlightColors.left, this._v5HeadlightColors.right);
    }

    v5HeadlightRight (args) {
        this._v5HeadlightColors.right = parseInt(args.COLOR, 10);
        return this._peripheral.setV5HeadlightColors(
            this._v5HeadlightColors.left, this._v5HeadlightColors.right);
    }

    underglowAll (args) {
        this._stopRainbow();
        const rgb = this._parseColor(args.COLOR);
        if (!rgb) return;
        for (let i = 0; i < 4; i++) {
            this._underglowColors[i] = rgb;
        }
        return this._peripheral.setUnderglowColors(this._underglowColors);
    }

    underglowOne (args) {
        this._stopRainbow();
        const rgb = this._parseColor(args.COLOR);
        const index = parseInt(args.LED, 10);
        if (!rgb || !(index >= 1 && index <= 4)) return;
        this._underglowColors[index - 1] = rgb;
        return this._peripheral.setUnderglowColors(this._underglowColors);
    }

    underglowOff () {
        this._stopRainbow();
        for (let i = 0; i < 4; i++) {
            this._underglowColors[i] = [0, 0, 0];
        }
        return this._peripheral.setUnderglowColors(this._underglowColors);
    }

    underglowRainbow () {
        this._startRainbow();
    }

    playBuzzerTone (args) {
        const freq = parseInt(args.FREQ, 10);
        const ms = parseInt(args.MS, 10);
        if (isNaN(freq) || isNaN(ms)) return;
        return this._peripheral.playTone(freq, ms);
    }

    playBuzzerNote (args) {
        const note = parseInt(args.NOTE, 10);
        const ms = parseInt(args.MS, 10);
        if (isNaN(note) || isNaN(ms)) return;
        // MIDI note number to frequency: note 69 is A4 (440 Hz).
        const freq = 440 * Math.pow(2, (note - 69) / 12);
        return this._peripheral.playTone(freq, ms);
    }

    _playNoteForPicker (midiNote, category) {
        // The category arrives as either the extension's display
        // name or its ID, depending on the editor version; accept
        // both and ignore pickers owned by other extensions.
        if (category !== this.getInfo().name && category !== EXTENSION_ID) return;
        const note = Number(midiNote);
        if (isNaN(note)) return;
        const frequency = 440 * Math.pow(2, (note - 69) / 12);
        if (this._peripheral.isConnected()) {
            this._peripheral.playTone(frequency, 250);
            return;
        }
        // Not connected yet (composing a project): fall back to a
        // local preview through the editor's audio engine.
        this._playLocalNotePreview(frequency, 250);
    }

    _playLocalNotePreview (frequency, durationMs) {
        const audioContext = this.runtime && this.runtime.audioEngine && this.runtime.audioEngine.audioContext;
        if (!audioContext || typeof audioContext.createOscillator !== 'function' || typeof audioContext.createGain !== 'function') return false;
        try {
            if (audioContext.state === 'suspended' && typeof audioContext.resume === 'function') {
                const resume = audioContext.resume();
                if (resume && typeof resume.catch === 'function') resume.catch(() => {});
            }
            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();
            const now = audioContext.currentTime;
            const end = now + Math.max(1, durationMs) / 1000;
            oscillator.type = 'square';
            oscillator.frequency.setValueAtTime(frequency, now);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.0001, end);
            oscillator.connect(gain);
            gain.connect(audioContext.destination);
            oscillator.start(now);
            oscillator.stop(end);
            return true;
        } catch (e) {
            return false;
        }
    }

    playBuzzerNoteMenu (args) {
        return this.playBuzzerNote({NOTE: args.NOTE_MENU, MS: args.MS});
    }

    stopBuzzer () {
        return this._peripheral.playTone(0, 0);
    }

    /**
     * Start the rainbow animation: the hue offset advances on a
     * timer and a fresh 0x83 frame is sent on every tick, so no
     * firmware support is needed. Setting a color manually or
     * turning the lamps off stops the animation.
     */
    _startRainbow () {
        this._stopRainbow();
        const step = () => {
            if (!this._peripheral.isConnected()) {
                this._stopRainbow();
                return false;
            }
            for (let i = 0; i < 4; i++) {
                this._underglowColors[i] = this._hsvToRgb(
                    (this._rainbowPhase + (i * 30)) % 360, 1, 1);
            }
            this._rainbowPhase = (this._rainbowPhase + 6) % 360;
            this._peripheral.setUnderglowColors(this._underglowColors);
            return true;
        };
        if (step()) {
            this._rainbowTimer = setInterval(step, 100);
        }
    }

    _stopRainbow () {
        if (this._rainbowTimer !== null) {
            clearInterval(this._rainbowTimer);
            this._rainbowTimer = null;
        }
    }

    /**
     * Convert HSV to an [r, g, b] triple with components in 0-255.
     * @param {number} h - hue in degrees (0-360).
     * @param {number} s - saturation (0-1).
     * @param {number} v - value (0-1).
     * @returns {Array<number>} the RGB triple.
     */
    _hsvToRgb (h, s, v) {
        const c = v * s;
        const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
        const m = v - c;
        let rgb;
        if (h < 60) rgb = [c, x, 0];
        else if (h < 120) rgb = [x, c, 0];
        else if (h < 180) rgb = [0, c, x];
        else if (h < 240) rgb = [0, x, c];
        else if (h < 300) rgb = [x, 0, c];
        else rgb = [c, 0, x];
        return rgb.map(component => Math.round((component + m) * 255));
    }

    /**
     * Parse a Scratch color value ('#rrggbb') into [r, g, b].
     * @param {*} value - the color argument value.
     * @returns {Array<number>|null} - the RGB triple, or null when invalid.
     */
    _parseColor (value) {
        if (typeof value !== 'string') return null;
        const match = /^#?([0-9a-fA-F]{6})$/.exec(value.trim());
        if (!match) return null;
        const num = parseInt(match[1], 16);
        return [(num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff];
    }

    splitToBools (value) {
      let bools = [];
      bools[0] = Math.floor(value / 8);
      bools[1] = Math.floor((value - bools[0] * 8) / 4);
      bools[2] = Math.floor((value - bools[0] * 8 - bools[1] * 4) / 2);
      bools[3] = (value - bools[0] * 8 - bools[1] * 4) % 2;
      return bools;
    }

    joinBools (bools) {
      return bools[0] * 8 + bools[1] * 4 + bools[2] * 2 + bools[3];
    }

    /**
     * Return the value of magnetic field strength.
     * @return {number} - the value of magnetic field strength [nano tesla].
     */
    getMagneticStrength () {
        return this._peripheral.magneticStrength;
    }

    /**
     * Return the value of acceleration on the specified axis.
     * @param {object} args - the block's arguments.
     * @property {AxisValues} AXIS - the axis (X, Y, Z).
     * @return {number} - the value of acceleration on the axis [milli-g].
     */
    getAcceleration (args) {
        switch (args.AXIS) {
        case AxisValues.X:
            return this._peripheral.accelerationX;
        case AxisValues.Y:
            return this._peripheral.accelerationY;
        case AxisValues.Z:
            return this._peripheral.accelerationZ;
        default:
            return 0;
        }
    }

    /**
     * Return the pitch angle of the car.
     * @return {number} - pitch in degrees (front up is positive, front down is negative).
     */
    getPitch () {
        return this._peripheral.pitch;
    }

    /**
     * Return the roll angle of the car.
     * @return {number} - roll in degrees (tilting right is positive, tilting left is negative).
     */
    getRoll () {
        return this._peripheral.roll;
    }
}

function setupTranslations () {
    if (!formatMessage || typeof formatMessage.setup !== 'function') return;
    const localeSetup = formatMessage.setup();
    const extTranslations = {
        'ja': {
            'scratch2maqueen.name': 'Scratch2Maqueen',
            'scratch2maqueen.connect': 'Maqueen に接続する',
            'scratch2maqueen.disconnect': 'Maqueen から切断する',
            'scratch2maqueen.isConnected': 'Maqueen に接続している?',
            'scratch2maqueen.lightLevel': '明るさ',
            'scratch2maqueen.compassHeading': '北からの角度',
            'scratch2maqueen.magneticForce': '磁力',
            'scratch2maqueen.acceleration': '加速度 [AXIS]',
            'scratch2maqueen.pitch': 'ピッチ',
            'scratch2maqueen.roll': 'ロール',
            'scratch2maqueen.playBuzzerTone': 'ブザーで [FREQ] Hz を [MS] ミリ秒鳴らす',
            'scratch2maqueen.playBuzzerNote': 'ブザーで音符 [NOTE] を [MS] ミリ秒鳴らす',
            'scratch2maqueen.playBuzzerNoteMenu': 'ブザーで音符 [NOTE_MENU] を [MS] ミリ秒鳴らす',
            'scratch2maqueen.stopBuzzer': 'ブザーを止める',
            'scratch2maqueen.leftMotorSpeed': '左モーターの速さを [VALUE] (-255〜255)にする',
            'scratch2maqueen.rightMotorSpeed': '右モーターの速さを [VALUE] (-255〜255)にする',
            'scratch2maqueen.getDistance': '前方の障害物との距離(cm)',
            'scratch2maqueen.waitUntilDistanceBelow': '前方の障害物が [DIST] cm 以下になるまで待つ',
            'scratch2maqueen.getPatrolLeft': '左側床の明るさ(黒:0, 白:1)',
            'scratch2maqueen.getPatrolRight': '右側床の明るさ(黒:0, 白:1)',
            'scratch2maqueen.ledLeft': '左側LED [LED_STATE]',
            'scratch2maqueen.ledRight': '右側LED [LED_STATE]',
            'scratch2maqueen.ledStateMenu.on': '入',
            'scratch2maqueen.ledStateMenu.off': '切',
            'scratch2maqueen.v5HeadlightLeft': 'V5専用 左ヘッドライトの色を [COLOR] にする',
            'scratch2maqueen.v5HeadlightRight': 'V5専用 右ヘッドライトの色を [COLOR] にする',
            'scratch2maqueen.underglowAll': '底面ライトの色を [COLOR] にする',
            'scratch2maqueen.underglowOne': '底面ライト [LED] 番の色を [COLOR] にする',

            'scratch2maqueen.underglowRainbow': '底面ライトを虹色に流す',
            'scratch2maqueen.underglowOff': '底面ライトを消す',
            'scratch2maqueen.headlightColorMenu.red': '赤',
            'scratch2maqueen.headlightColorMenu.green': '緑',
            'scratch2maqueen.headlightColorMenu.yellow': '黄',
            'scratch2maqueen.headlightColorMenu.blue': '青',
            'scratch2maqueen.headlightColorMenu.purple': '紫',
            'scratch2maqueen.headlightColorMenu.cyan': 'シアン',
            'scratch2maqueen.headlightColorMenu.white': '白',
            'scratch2maqueen.headlightColorMenu.off': '消灯'
        },
        'ja-Hira': {
            'scratch2maqueen.name': 'Scratch2Maqueen',
            'scratch2maqueen.connect': 'Maqueen にせつぞくする',
            'scratch2maqueen.disconnect': 'Maqueen からせつだんする',
            'scratch2maqueen.isConnected': 'Maqueen にせつぞくしている?',
            'scratch2maqueen.lightLevel': 'あかるさ',
            'scratch2maqueen.compassHeading': 'きたからのかくど',
            'scratch2maqueen.magneticForce': 'じりょく',
            'scratch2maqueen.acceleration': 'かそくど [AXIS]',
            'scratch2maqueen.pitch': 'ピッチ',
            'scratch2maqueen.roll': 'ロール',
            'scratch2maqueen.playBuzzerTone': 'ブザーで [FREQ] Hz を [MS] ミリびょうならす',
            'scratch2maqueen.playBuzzerNote': 'ブザーでおんぷ [NOTE] を [MS] ミリびょうならす',
            'scratch2maqueen.playBuzzerNoteMenu': 'ブザーでおんぷ [NOTE_MENU] を [MS] ミリびょうならす',
            'scratch2maqueen.stopBuzzer': 'ブザーをとめる',
            'scratch2maqueen.leftMotorSpeed': 'ひだりモーターのはやさを [VALUE] (-255〜255)にする',
            'scratch2maqueen.rightMotorSpeed': 'みぎモーターのはやさを [VALUE] (-255〜255)にする',
            'scratch2maqueen.getDistance': 'ぜんぽうのしょうがいぶつとのきょり(cm)',
            'scratch2maqueen.waitUntilDistanceBelow': 'ぜんぽうのしょうがいぶつが [DIST] cm いかに なるまでまつ',
            'scratch2maqueen.getPatrolLeft': 'ひだりがわゆかのあかるさ(くろ:0, しろ:1)',
            'scratch2maqueen.getPatrolRight': 'みぎがわゆかのあかるさ(くろ:0, しろ:1)',
            'scratch2maqueen.ledLeft': 'ひだりがわLED [LED_STATE]',
            'scratch2maqueen.ledRight': 'みぎがわLED [LED_STATE]',
            'scratch2maqueen.ledStateMenu.on': 'いり',
            'scratch2maqueen.ledStateMenu.off': 'きり',
            'scratch2maqueen.v5HeadlightLeft': 'V5せんよう ひだりヘッドライトのいろを [COLOR] にする',
            'scratch2maqueen.v5HeadlightRight': 'V5せんよう みぎヘッドライトのいろを [COLOR] にする',
            'scratch2maqueen.headlightColorMenu.red': 'あか',
            'scratch2maqueen.headlightColorMenu.green': 'みどり',
            'scratch2maqueen.headlightColorMenu.yellow': 'きいろ',
            'scratch2maqueen.headlightColorMenu.blue': 'あお',
            'scratch2maqueen.headlightColorMenu.purple': 'むらさき',
            'scratch2maqueen.headlightColorMenu.cyan': 'シアン',
            'scratch2maqueen.headlightColorMenu.white': 'しろ',
            'scratch2maqueen.headlightColorMenu.off': 'けす'
        }
    };
    for (const locale in extTranslations) {
        if (!localeSetup.translations[locale]) {
            localeSetup.translations[locale] = {};
        }
        Object.assign(localeSetup.translations[locale], extTranslations[locale]);
    }
}

const entryTranslations = {
    'ja': {
        'scratch2maqueen.entry.name': 'Scratch2Maqueen',
        'scratch2maqueen.entry.description': 'micro:bit 経由で Maqueen ロボットカーを Bluetooth 制御する'
    }
};

let entryFormatMessage = messageData => messageData.defaultMessage;

const entry = {
    get name () {
        return entryFormatMessage({
            id: 'scratch2maqueen.entry.name',
            defaultMessage: 'Scratch2Maqueen',
            description: 'name of the extension'
        });
    },
    extensionId: EXTENSION_ID,
    extensionURL: 'https://naominix.github.io/xcx-scratch2maqueen/dist/scratch2maqueen.mjs',
    collaborator: 'naominix',
    iconURL: blockIconURI,
    insetIconURL: blockIconURI,
    get description () {
        return entryFormatMessage({
            id: 'scratch2maqueen.entry.description',
            defaultMessage: 'Control a Maqueen robot car through micro:bit over Bluetooth',
            description: 'Description for this extension'
        });
    },
    tags: [],
    featured: true,
    disabled: false,
    bluetoothRequired: false,
    internetConnectionRequired: false,
    setFormatMessage: formatter => {
        entryFormatMessage = formatter;
    },
    translationMap: entryTranslations
};

export {Scratch2MaqueenBlocks as blockClass, entry}; // loadable-extension needs these exports.
export default entry;
