import { useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { CategoryIcon } from '../ui/CategoryIcon'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { CategoryModal } from './CategoryModal'
import { useCategories } from '../../hooks/useCategories'
import type { Category } from '../../types'

export function CategoryManager() {
  const { categories, deleteCategory } = useCategories()
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const handleDelete = async () => {
    if (!deletingCategory) return
    setDeleteLoading(true)
    const { error } = await deleteCategory(deletingCategory.id)
    setDeleteLoading(false)
    if (error) toast.error('Failed to delete category')
    else toast.success('Category deleted')
    setDeletingCategory(null)
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Categories</h2>
          <p className="text-sm text-muted">Manage your expense categories</p>
        </div>
        <Button size="sm" onClick={() => setShowAdd(true)}>
          <Plus size={16} />
          Add
        </Button>
      </div>

      <ul className="bg-dark-card border border-dark-border rounded-2xl divide-y divide-dark-border">
        {categories.map(cat => (
          <li key={cat.id} className="flex items-center gap-3 pl-4 pr-2 py-1">
            <CategoryIcon icon={cat.icon} color={cat.color} size={18} />
            <span className="text-sm font-medium text-ink flex-1 min-w-0 truncate">{cat.name}</span>
            <button
              type="button"
              onClick={() => setEditingCategory(cat)}
              aria-label={`Edit ${cat.name}`}
              className="min-h-11 min-w-11 flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-dark-border transition-colors"
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              onClick={() => setDeletingCategory(cat)}
              aria-label={`Delete ${cat.name}`}
              className="min-h-11 min-w-11 flex items-center justify-center rounded-full text-muted hover:text-red-300 hover:bg-dark-border transition-colors"
            >
              <Trash2 size={16} />
            </button>
          </li>
        ))}
      </ul>

      <CategoryModal isOpen={showAdd} onClose={() => setShowAdd(false)} />

      <CategoryModal
        isOpen={!!editingCategory}
        onClose={() => setEditingCategory(null)}
        category={editingCategory}
      />

      <ConfirmDialog
        isOpen={!!deletingCategory}
        onClose={() => setDeletingCategory(null)}
        onConfirm={handleDelete}
        title="Delete category"
        message={`Are you sure you want to delete "${deletingCategory?.name}"? Expenses in this category won't be deleted but will become uncategorized.`}
        loading={deleteLoading}
      />
    </section>
  )
}
