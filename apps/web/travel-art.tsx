import type { Category } from '../../packages/domain/types'

const visual = { transfer: 'taxi', stay: 'key', activity: 'camera', other: 'map' } as const
export type TravelItem = (typeof visual)[Category] | 'pass' | 'folio' | 'bag' | 'paper' | 'flight'
export function TravelArt({ item, className = '' }: { item: TravelItem; className?: string }) {
  return (
    <img
      src={'/story/' + item + '.webp'}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={'travel-art art-' + item + ' ' + className}
    />
  )
}
export function BookingArt({ type }: { type: Category }) {
  return (
    <span className={'booking-icon ' + type} aria-hidden="true">
      <TravelArt item={visual[type]} />
    </span>
  )
}
export function JourneyScene({ kind }: { kind: 'check' | 'account' | 'practice' }) {
  return (
    <div className={'journey-scene scene-' + kind} aria-hidden="true">
      {kind === 'check' && (
        <>
          <TravelArt item="map" />
          <TravelArt item="paper" />
        </>
      )}
      {kind === 'account' && (
        <>
          <TravelArt item="bag" />
          <TravelArt item="folio" />
        </>
      )}
      {kind === 'practice' && (
        <>
          <TravelArt item="pass" />
          <TravelArt item="taxi" />
        </>
      )}
    </div>
  )
}
