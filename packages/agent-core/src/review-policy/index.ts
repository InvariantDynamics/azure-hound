export interface ReviewPolicy {
  readonly kind: 'review-policy';
}

export const reviewPolicyKind = 'review-policy' as const;
