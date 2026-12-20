/** The numbers of participants that an app accepts. */
export class AppLimits {
  static readonly MAX_PARTICIPANTS = 8;

  constructor(
    readonly min: number,
    readonly max: number,
  ) {}
}
