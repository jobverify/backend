const ONBOARDING_PROFILE_FIELDS = ['branch', 'passingYear'];

export const isOnboardingComplete = (profile) =>
  ONBOARDING_PROFILE_FIELDS.every(field => Boolean(profile?.[field]));

// Match truthiness for stored strings/numbers, including absent legacy fields.
export const onboardingCompleteExpression = {
  $and: ONBOARDING_PROFILE_FIELDS.map(field => ({
    $not: [{ $in: [{ $ifNull: [`$profile.${field}`, null] }, [null, false, 0, '']] }],
  })),
};
