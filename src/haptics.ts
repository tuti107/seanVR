/** コントローラーをふるえさせる。手だけのときや、対応していない機器では何もしない。 */
export function pulse(source: XRInputSource | undefined, strength: number, ms: number): void {
  const actuator = source?.gamepad?.hapticActuators?.[0] as
    | { pulse?: (value: number, duration: number) => Promise<unknown> }
    | undefined;
  actuator?.pulse?.(strength, ms)?.catch?.(() => {});
}
