// All identities, relationships and clock facts come from the service.
forbid(principal, action, resource is Trip) unless { resource.active };

permit(principal, action == Action::"view", resource)
when { principal == resource.owner || (resource has companion && principal == resource.companion) };

permit(principal, action in [Action::"edit", Action::"invite"], resource)
when { principal == resource.owner };
permit(principal, action == Action::"step", resource)
when { principal == resource.owner && resource.practice };

permit(principal, action == Action::"join", resource)
when { principal != resource.owner && !(resource has companion) && context.slotValid };
permit(principal, action == Action::"depart", resource)
when { resource has companion && (principal == resource.owner || principal == resource.companion) };

permit(principal, action == Action::"assign", resource)
when { principal == resource.owner && resource.actionOpen };
permit(principal, action == Action::"take", resource)
when { principal == resource.owner && resource.actionOpen && !(resource has holder) };

permit(principal, action in [Action::"acknowledge",Action::"report"], resource)
when {
  (principal == resource.owner || (resource has companion && principal == resource.companion)) &&
  resource.actionOpen && resource has holder && principal == resource.holder &&
  context.attemptedRevision == resource.revision && context.attemptedPhase == resource.phase
};

// A previously authorized traveler can still read the trip after a correction.
// Their old promise cannot authorize a report on the revised deadline.
forbid(principal, action == Action::"report", resource)
unless {
  resource has ackHolder && resource.ackHolder == principal &&
  resource.ackRevision == resource.revision && resource.ackPhase == resource.phase &&
  resource.sameTerms && context.outcomeValid
};

permit(principal, action == Action::"follow", resource)
when { principal == resource.owner || (resource has reporter && principal == resource.reporter &&
  resource has companion && principal == resource.companion) };

permit(principal, action == Action::"account", resource) when { principal == resource };
permit(principal, action == Action::"create", resource) when { principal == resource && context.space };
permit(principal, action == Action::"credentials", resource) when { principal == resource && context.fresh };
