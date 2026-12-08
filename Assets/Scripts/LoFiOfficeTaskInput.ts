/**
 * LoFiOfficeTaskInput
 * Plain helper class (not a component). Opens the Specs AR text keyboard via
 * global.textInputSystem and reports committed text. Never throws: every
 * failure path is reported through onFail, and at most one of onCommit/onFail
 * fires per request.
 */
export class LoFiOfficeTaskInput {
  private owner: BaseScriptComponent;
  private open: boolean = false;
  private finished: boolean = true;
  private requestId: number = 0;
  private text: string = "";
  private timeoutEvent: DelayedCallbackEvent | null = null;
  private timeoutRequestId: number = -1;
  private onCommitCb: ((text: string) => void) | null = null;
  private onFailCb: ((reason: string) => void) | null = null;

  constructor(owner: BaseScriptComponent) {
    this.owner = owner;
  }

  isAvailable(): boolean {
    try {
      const g: any = global as any;
      return g !== undefined && g.textInputSystem !== undefined && g.textInputSystem !== null;
    } catch (e) {
      return false;
    }
  }

  isOpen(): boolean {
    return this.open;
  }

  requestText(
    onCommit: (text: string) => void,
    onFail: (reason: string) => void,
    timeoutSec?: number,
    initialText?: string
  ): void {
    try {
      if (this.open) {
        return;
      }
      if (!this.isAvailable()) {
        this.safeCall(() => onFail("unavailable"));
        return;
      }

      this.requestId++;
      const myId = this.requestId;
      this.open = true;
      this.finished = false;
      const startText = initialText !== undefined && initialText !== null ? String(initialText) : "";
      this.text = startText;
      this.onCommitCb = onCommit;
      this.onFailCb = onFail;

      const options = new TextInputSystem.KeyboardOptions();
      options.keyboardType = TextInputSystem.KeyboardType.Text;
      options.returnKeyType = TextInputSystem.ReturnKeyType.Done;
      options.initialText = startText;
      options.enablePreview = true;

      options.onTextChanged = (newText: string, _range: vec2) => {
        if (myId !== this.requestId || this.finished) return;
        this.cancelTimeout();
        this.text = newText !== undefined && newText !== null ? String(newText) : "";
      };

      options.onReturnKeyPressed = () => {
        if (myId !== this.requestId || this.finished) return;
        this.cancelTimeout();
        if (this.text.trim().length > 0) {
          this.finishCommit(true);
        }
      };

      options.onKeyboardStateChanged = (keyboardIsOpen: boolean) => {
        if (myId !== this.requestId || this.finished) return;
        this.cancelTimeout();
        if (!keyboardIsOpen) {
          if (this.text.trim().length > 0) {
            this.finishCommit(false);
          } else {
            this.finishFail("cancelled", false);
          }
        }
      };

      options.onError = (error: number, description: string) => {
        if (myId !== this.requestId || this.finished) return;
        this.finishFail("error: " + String(error) + " " + String(description), true);
      };

      this.startTimeout(myId, timeoutSec !== undefined && timeoutSec > 0 ? timeoutSec : 20);

      try {
        global.textInputSystem.requestKeyboard(options);
      } catch (e) {
        this.finishFail("error: " + String(e), false);
      }
    } catch (outer) {
      // Construction of options or event setup failed.
      if (!this.finished) {
        this.finishFail("error: " + String(outer), true);
      } else {
        this.open = false;
      }
    }
  }

  // ---- internals ----

  private finishCommit(dismiss: boolean): void {
    if (this.finished) return;
    this.finished = true;
    this.open = false;
    this.cancelTimeout();
    const cb = this.onCommitCb;
    const value = this.text.trim();
    this.onCommitCb = null;
    this.onFailCb = null;
    if (dismiss) this.safeDismiss();
    if (cb) this.safeCall(() => cb(value));
  }

  private finishFail(reason: string, dismiss: boolean): void {
    if (this.finished) return;
    this.finished = true;
    this.open = false;
    this.cancelTimeout();
    const cb = this.onFailCb;
    this.onCommitCb = null;
    this.onFailCb = null;
    if (dismiss) this.safeDismiss();
    if (cb) this.safeCall(() => cb(reason));
  }

  private startTimeout(id: number, seconds: number): void {
    try {
      if (!this.timeoutEvent) {
        this.timeoutEvent = this.owner.createEvent("DelayedCallbackEvent");
        this.timeoutEvent.bind(() => {
          if (this.timeoutRequestId !== this.requestId || this.finished) return;
          this.timeoutRequestId = -1;
          this.finishFail("timeout", true);
        });
      }
      this.timeoutRequestId = id;
      this.timeoutEvent.reset(seconds);
    } catch (e) {
      print("[LoFiOfficeTaskInput] timeout setup failed: " + String(e));
    }
  }

  private cancelTimeout(): void {
    this.timeoutRequestId = -1;
  }

  private safeDismiss(): void {
    try {
      if (this.isAvailable()) {
        global.textInputSystem.dismissKeyboard();
      }
    } catch (e) {
      print("[LoFiOfficeTaskInput] dismissKeyboard failed: " + String(e));
    }
  }

  private safeCall(fn: () => void): void {
    try {
      fn();
    } catch (e) {
      print("[LoFiOfficeTaskInput] callback threw: " + String(e));
    }
  }
}
