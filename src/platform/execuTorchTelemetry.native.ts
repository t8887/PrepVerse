import { setTelemetryEnabled } from 'react-native-executorch';

/** Disable ExecuTorch telemetry at startup (SPEC §2.4 / hard rule 4). */
export function disableExecuTorchTelemetry(): void {
  setTelemetryEnabled(false);
}
