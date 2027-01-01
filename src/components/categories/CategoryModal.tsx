import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { CategoryIcon } from '../ui/CategoryIcon'
import { useCategories } from '../../hooks/useCategories'
import { CATEGORY_COLORS, CATEGORY_ICONS } from '../../utils/constants'
import type { Category, CategoryFormData } from '../../types'

interface CategoryModalProps {
  isOpen: boolean
  onClose: () => void
  category?: Category | null
}

export function CategoryModal({ isOpen, onClose, category }: CategoryModalProps) {
  const { addCategory, updateCategory } = useCategories()
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState<CategoryFormData>({
    name: '',
    color: CATEGORY_COLORS[0],
    icon: CATEGORY_ICONS[0],
  })

  useEffect(() => {
    if (isOpen) {
      if (category) {
        setForm({ name: category.name, color: category.color, icon: category.icon })
      } else {
        setForm({ name: '', color: CATEGORY_COLORS[0], icon: CATEGORY_ICONS[0] })
      }
    }
  }, [isOpen, category])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) {
      toast.error('Please enter a category name')
      return
    }

    setLoading(true)
    const { error } = category
      ? await updateCategory(category.id, form)
      : await addCategory(form)

    setLoading(false)
    if (error) {
      toast.error(`Failed to ${category ? 'update' : 'create'} category`)
    } else {
      toast.success(`Category ${category ? 'updated' : 'created'}`)
      onClose()
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={category ? 'Edit category' : 'New category'}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <Input
          label="Name"
          type="text"
          placeholder="e.g. Groceries"
          value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          data-autofocus
        />

        <div>
          <p id="cat-color" className="block text-sm font-medium text-zinc-200 mb-2">Color</p>
          <div role="group" aria-labelledby="cat-color" className="flex flex-wrap gap-1">
            {CATEGORY_COLORS.map(color => (
              <button
                key={color}
                type="button"
                onClick={() => setForm(f => ({ ...f, color }))}
                aria-label={`Color ${color}`}
                aria-pressed={form.color === color}
                className={`min-h-11 min-w-11 flex items-center justify-center rounded-full ${
                  form.color === color ? 'ring-2 ring-accent' : ''
                }`}
              >
                <span className="block size-7 rounded-full" style={{ backgroundColor: color }} />
              </button>
            ))}
          </div>
        </div>

        <div>
          <p id="cat-icon" className="block text-sm font-medium text-zinc-200 mb-2">Icon</p>
          <div role="group" aria-labelledby="cat-icon" className="grid grid-cols-5 gap-2 max-h-48 overflow-y-auto p-1">
            {CATEGORY_ICONS.map(icon => (
              <button
                key={icon}
                type="button"
                onClick={() => setForm(f => ({ ...f, icon }))}
                aria-label={`Icon ${icon}`}
                aria-pressed={form.icon === icon}
                className={`min-h-11 min-w-11 flex items-center justify-center rounded-xl border transition-colors ${
                  form.icon === icon
                    ? 'border-transparent bg-dark-border ring-2 ring-accent'
                    : 'border-dark-border hover:bg-dark-border'
                }`}
              >
                <CategoryIcon icon={icon} color={form.color} size={18} />
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <Button variant="secondary" type="button" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button type="submit" loading={loading} className="flex-1">
            {category ? 'Update' : 'Create'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
