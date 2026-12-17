import { useId, useRef } from 'react'
import { EllipsisVertical, Eye, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import type { Application } from './applications'

export type RowAction = 'view' | 'edit' | 'status' | 'delete'

type Props = {
  application: Application
  disabled: boolean
  onChoose: (action: RowAction, application: Application) => void
}

export function ApplicationActions({ application, disabled, onChoose }: Props) {
  const id = useId()
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  // The native popover floats above the table, even on its last row.
  function positionMenu() {
    const button = trigger.current?.getBoundingClientRect()
    const popup = menu.current
    if (!button || !popup) return
    const spaceBelow = window.innerHeight - button.bottom
    popup.style.right = Math.max(8, document.documentElement.clientWidth - button.right) + 'px'
    popup.style.top = spaceBelow < 195 && button.top > spaceBelow
      ? 'auto' : button.bottom + 4 + 'px'
    popup.style.bottom = popup.style.top === 'auto'
      ? window.innerHeight - button.top + 4 + 'px' : 'auto'
  }

  function choose(action: RowAction) {
    menu.current?.hidePopover()
    trigger.current?.focus({ preventScroll: true })
    onChoose(action, application)
  }

  return (
    <>
      <button className="more" ref={trigger} disabled={disabled} popoverTarget={id}
        aria-label={`Actions for ${application.company}, ${application.position}`}
        onClick={positionMenu}>
        <EllipsisVertical size={19} />
      </button>
      <div className="row-menu" popover="auto" ref={menu} id={id}>
        <button onClick={() => choose('view')}><Eye size={16} />View details</button>
        <button onClick={() => choose('edit')}><Pencil size={16} />Edit application</button>
        <button onClick={() => choose('status')}><RefreshCw size={16} />Change status</button>
        <button className="remove" onClick={() => choose('delete')}><Trash2 size={16} />Delete</button>
      </div>
    </>
  )
}
