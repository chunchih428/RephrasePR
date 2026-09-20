import type {ComponentType, SVGProps} from 'react'

type IconComponent = ComponentType<
  SVGProps<SVGSVGElement> & {size?: number | 'small' | 'medium' | 'large'}
>

export function Octicon({
  icon: Icon,
  size,
  className,
}: {
  icon: IconComponent
  size?: number | 'small' | 'medium' | 'large'
  className?: string
}) {
  return <Icon aria-hidden="true" className={className} size={size} />
}
