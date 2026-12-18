import { DELHI, resolve } from './time'
import { newTerms, newWork } from './types'
import type { Booking, Itinerary, Terms } from './types'

export const delhi = (time: string, date = '2026-12-19') => resolve({ date, time, zone: DELHI })
export const steps = ['16:48', '16:50', '16:51', '16:55'].map((t) => delhi(t))
export function practiceTerms(adjusted = false, correction = false, independent = true): Terms[] {
  const before = correction ? '16:55' : '17:00'
  const pickup = 'Be ready for your fixed pickup by 18:00.'
  const change = `Request a pickup change before ${before}.`
  const stay = 'Arrive by 21:30'
  const notify = 'notify us before 18:30 if arriving later.'
  const header = '19 Dec 2026 · Delhi local time. '
  return [
    {
      ...newTerms(),
      pickup: adjusted ? 'adjusts' : 'fixed',
      condition: adjusted ? 'applies' : 'unsure',
      source:
        header +
        (adjusted
          ? 'The printed pickup is 18:00. Pickup adjusts to actual landing if you provided your flight details.'
          : pickup + ' ' + change),
      minutes: 20,
      route: 'Exit the terminal and reach the pickup point',
      independent: true,
      required: adjusted ? null : delhi('18:00'),
      requiredQuote: adjusted ? '' : pickup,
      rule: adjusted
        ? null
        : {
            doing: 'change',
            trigger: 'late',
            op: 'before',
            at: delhi(before),
            lead: null,
            quote: change,
            unusual: false,
          },
      reason: adjusted ? 'condition' : 'none',
    },
    {
      ...newTerms(),
      label: 'Hotel check-in',
      type: 'stay',
      pickup: 'na',
      source: header + stay + ' or ' + notify,
      minutes: 70,
      route: 'Exit the terminal and take a separate ride',
      independent,
      required: delhi('21:30'),
      requiredQuote: stay,
      rule: {
        doing: 'notify',
        trigger: 'late',
        op: 'before',
        at: delhi('18:30'),
        lead: null,
        quote: notify,
        unusual: false,
      },
      reason: 'none',
    },
    {
      ...newTerms(),
      label: 'Old Delhi tour',
      type: 'activity',
      pickup: 'na',
      source: 'Old Delhi walk starts at 09:00 on 20 Dec 2026. Meet at the gate.',
      reason: 'missing',
    },
  ]
}
export function sample(time = '19:00', adjusted = false, independent = true): Itinerary {
  const bookings = practiceTerms(adjusted, false, independent).map((b, i): Booking => ({
    ...b,
    id: ['pickup', 'hotel', 'tour'][i],
    work: newWork(),
    requirementReview: b.required || b.pickup === 'adjusts' ? { by: 'example', at: steps[0].ms } : undefined,
    ruleReview: b.rule ? { by: 'example', at: steps[0].ms } : undefined,
  }))
  return {
    title: 'Delhi in the fog',
    place: 'Delhi',
    cause: 'Winter fog',
    baseline: delhi('17:15'),
    arrival: delhi(time),
    bookings,
  }
}
