import { useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useStarfield } from '../hooks/useStarfield'
import styles from './StarCanvas.module.css'

export default function StarCanvas() {
  const canvasRef = useRef(null)
  const { pathname, state } = useLocation()
  // Links can ask for a calm arrival (no warp burst), e.g. Previous / Next
  // on a work page, where you're browsing rather than travelling.
  useStarfield(canvasRef, pathname, Boolean(state?.calm))
  return <canvas ref={canvasRef} className={styles.canvas} />
}
