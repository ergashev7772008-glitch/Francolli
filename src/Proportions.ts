// Only dimensionless proportions leave the browser. The mannequin is a visual
// approximation, not a prediction of the correct size.
export interface Proportions {
  stature: number;
  breadth: number;
}

export function proportions(cm: number, kg?: number): Proportions {
  const height = cm / 177;
  const shape =
    kg === undefined
      ? 0
      : 0.52 * Math.tanh(Math.log(kg / (72 * height ** 2)) * 0.98);
  return {
    stature: Math.round(100 * height),
    breadth: Math.round(100 * height ** -0.46 * (1 + shape)),
  };
}

export function validProportions(value: Proportions): boolean {
  return (
    !!value &&
    Number.isInteger(value.stature) &&
    value.stature >= 45 &&
    value.stature <= 142 &&
    Number.isInteger(value.breadth) &&
    value.breadth >= 38 &&
    value.breadth <= 222
  );
}

export function describeShape(shape?: Proportions) {
  if (
    !shape ||
    !validProportions(shape) ||
    (shape.stature === 100 && shape.breadth === 100)
  )
    return "Keep the same body proportions.";
  const { stature, breadth } = shape;
  const build =
    breadth > 121
      ? "broad, full waist, chest and thighs"
      : breadth > 106
        ? "slightly wider torso and thighs"
        : breadth < 84
          ? "slender body with a narrow waist"
          : breadth < 96
            ? "slightly leaner frame"
            : "regular build";
  const height =
    stature > 104
      ? "taller proportions with longer limbs"
      : stature < 96
        ? "shorter proportions with shorter limbs"
        : "average stature";
  return (
    "Adjust the mannequin before dressing it: " +
    height +
    ", " +
    build +
    ". Relative to the guide, use " +
    stature +
    "% stature and " +
    breadth +
    "% body width relative to height. Tailor the fit to that silhouette while preserving realistic anatomy."
  );
}
