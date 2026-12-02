import { ValidationError } from "@/domain/errors";
import { PricingTier } from "@/domain/types";

/**
 * DESIGN PATTERN (Behavioral): Strategy Pattern
 * ---------------------------------------------------------------------------
 * Encapsulates interchangeable ticket-pricing algorithms behind a single
 * `PricingStrategy` interface. `BookingService` delegates price calculation
 * to a concrete strategy selected at runtime without embedding conditional
 * discount logic inside the booking workflow.
 */
export interface PricingStrategy {
  readonly tier: PricingTier;
  calculatePrice(basePriceBdt: number): number;
  getDiscountLabel(): string;
}

/**
 * Standard admission rate: 100% of base ticket price.
 */
export class RegularPricingStrategy implements PricingStrategy {
  public readonly tier: PricingTier = "REGULAR";

  public calculatePrice(basePriceBdt: number): number {
    assertValidBasePrice(basePriceBdt);
    return Math.round(basePriceBdt);
  }

  public getDiscountLabel(): string {
    return "Regular (100% standard rate)";
  }
}

/**
 * Student concession rate: 50% discount on base ticket price.
 */
export class StudentPricingStrategy implements PricingStrategy {
  public readonly tier: PricingTier = "STUDENT";

  public calculatePrice(basePriceBdt: number): number {
    assertValidBasePrice(basePriceBdt);
    return Math.round(basePriceBdt * 0.5);
  }

  public getDiscountLabel(): string {
    return "Student Discount (50% off)";
  }
}

/**
 * Early-bird promotional rate: 25% discount on base ticket price.
 */
export class EarlyBirdPricingStrategy implements PricingStrategy {
  public readonly tier: PricingTier = "EARLY_BIRD";

  public calculatePrice(basePriceBdt: number): number {
    assertValidBasePrice(basePriceBdt);
    return Math.round(basePriceBdt * 0.75);
  }

  public getDiscountLabel(): string {
    return "Early Bird (25% off)";
  }
}

function assertValidBasePrice(basePriceBdt: number): void {
  if (typeof basePriceBdt !== "number" || Number.isNaN(basePriceBdt) || basePriceBdt < 0) {
    throw new ValidationError("Base price must be a non-negative number.");
  }
}

const STRATEGY_REGISTRY: Record<PricingTier, PricingStrategy> = {
  REGULAR: new RegularPricingStrategy(),
  STUDENT: new StudentPricingStrategy(),
  EARLY_BIRD: new EarlyBirdPricingStrategy(),
};

/**
 * Uniformly resolves a PricingStrategy instance from a PricingTier key.
 */
export class PricingStrategyResolver {
  public static resolve(tier: PricingTier): PricingStrategy {
    const strategy = STRATEGY_REGISTRY[tier];
    if (!strategy) {
      throw new ValidationError(`Unsupported pricing tier: '${String(tier)}'.`);
    }
    return strategy;
  }
}
