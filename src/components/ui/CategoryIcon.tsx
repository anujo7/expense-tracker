import { categoryIcons } from '../../utils/constants'

interface CategoryIconProps {
  icon: string
  color: string
  size?: number
  className?: string
}

export function CategoryIcon({ icon, color, size = 20, className = '' }: CategoryIconProps) {
  const IconComponent = Object.hasOwn(categoryIcons, icon)
    ? categoryIcons[icon as keyof typeof categoryIcons]
    : categoryIcons.tag

  return (
    <div
      className={`flex items-center justify-center rounded-full ${className}`}
      style={{
        backgroundColor: `${color}15`,
        width: size + 16,
        height: size + 16,
      }}
    >
      {/* Lightened so dark category colours still read on the dark cards. */}
      <IconComponent size={size} style={{ color: `color-mix(in oklab, ${color} 75%, white)` }} />
    </div>
  )
}
