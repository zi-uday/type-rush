import { motion, AnimatePresence } from 'framer-motion'
import { IconClose } from './Icons.jsx'

export function Modal({ open, onClose, title, children }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div className="modal" role="dialog" aria-label={title} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 8, opacity: 0 }} transition={{ duration: 0.2 }}>
            <div className="modal-head">
              <h3>{title}</h3>
              <button className="navbtn icon" onClick={onClose} aria-label="Close"><IconClose /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export const Screen = ({ children, k }) => (
  <motion.div key={k} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22, ease: 'easeOut' }}>
    {children}
  </motion.div>
)

export const MODE_LABEL = {
  quick: 'Quick Race',
  practice: 'Practice',
  timetrial: 'Time Trial',
  championship: 'Championship',
  challenge: 'Challenge',
}

export const fmtTime = (s) => {
  if (s == null) return 'DNF'
  const m = Math.floor(s / 60)
  const r = s - m * 60
  return m ? `${m}:${r.toFixed(1).padStart(4, '0')}` : `${r.toFixed(2)}s`
}

export const ordinal = (n) => {
  if (!n) return '–'
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}
