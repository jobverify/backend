export function resolveKeeperWorksites(post) {
  const evidence = post.sourceNativeCountryEvidence
  if (post.country !== 'Ireland' || !evidence?.primary?.length || !evidence.assignedOffices?.length
    || evidence.primary.some(place => place.country !== 'Ireland')
    || evidence.assignedOffices.some(office => office.country !== 'Ireland'
      && !(office.country == null && office.originalOffice?.name === 'EMEA'))) return null

  const requiresResidency = /\bqualified candidates must permanently reside in Ireland\b/i.test(post.sourceNativeContentText || '')
  return requiresResidency ? new Set(['Ireland']) : null
}
