import { useRef } from 'react'
import { usePageMeta } from '../hooks/usePageMeta'
import styles from './About.module.css'

const RESUME_URL = encodeURI('/Kyumin Han Resume.pdf')

export default function About() {
  usePageMeta({ title: 'About', description: 'Who Kyumin Han is and what they make: music, art, video, writing, and code.' })
  const resumeRef = useRef(null)
  return (
    <div className={styles.page}>
      <div className={styles.grid}>
        {/* Left column */}
        <div className={styles.left}>
          <p className={styles.eyebrow}>✦ About</p>
          <h1 className={styles.heading}>
            <em>About Me</em>
          </h1>
          <div className={styles.body}>
            <p>
              Hello! My name is Kyumin Han, and I'm a growing developer working 
              at the intersection of music, visual arts, writing, and code. 
              
            </p>
            <p>
              I'm currently based in the Bay Area seeking out early career opportunities.
            </p>
            <p>
              This portfolio is a map of where I've been and where I'm
              going! 
              Thank you for visiting, I hope you have a wonderful day!
            </p>
          </div>

          {/* Resume — opens the PDF in an in-page viewer (public/Kyumin Han Resume.pdf) */}
          <button type="button" className={styles.cvLink} onClick={() => resumeRef.current?.showModal()}>
            View Resume ✦
          </button>

          <dialog
            ref={resumeRef}
            className={styles.resumeDialog}
            aria-label="Resume"
            onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close() }}
          >
            <div className={styles.resumeInner}>
              <div className={styles.resumeBar}>
                <span className={styles.resumeTitle}>Resume</span>
                <div className={styles.resumeActions}>
                  <a href={RESUME_URL} target="_blank" rel="noreferrer">Open in new tab ↗</a>
                  <button type="button" onClick={() => resumeRef.current?.close()} aria-label="Close resume">✕</button>
                </div>
              </div>
              <iframe src={`${RESUME_URL}#view=FitH`} title="Kyumin Han resume" className={styles.resumeFrame} />
            </div>
          </dialog>
        </div>

        {/* Right column */}
        <div className={styles.right}>
          <div className={styles.portrait}>
            <img src="/images/seaside-headshot.webp" alt="Portrait of Kyumin Han" width="1600" height="1600" />
          </div>

          <ul className={styles.disciplines}>
            {[
              { label: 'Music & Sound', detail: 'Composition, Production, Songwriting' },
              { label: 'Visual Art & Videography', detail: 'Painting, Illustration, Mixed media' },
              { label: 'Writing & Reflection', detail: 'Essays, Blogs, Poetry' },
              { label: 'Software & Code', detail: 'Web, Projects, Development' },
            ].map((d) => (
              <li key={d.label} className={styles.discipline}>
                <div>
                  <p className={styles.disciplineLabel}>{d.label}</p>
                  <p className={styles.disciplineDetail}>{d.detail}</p>
                </div>
              </li>
            ))}
          </ul>

          {/* Selected exhibitions / releases / credits */}
          <div className={styles.credits}>
            <p className={styles.creditsHeading}>Release History</p>
            {[
              { year: '2026', text: ['Album soon'] },
              { year: '2025', text: 'Beloved single released' },
              { year: '2024', text: 'To:Day EP released' },
              { year: '2022', text: 'To:Morrow EP released' },
            ].map((c, i) => (
              <div key={i} className={styles.credit}>
                <span className={styles.creditYear}>{c.year}</span>
                <span className={styles.creditText}>{c.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
