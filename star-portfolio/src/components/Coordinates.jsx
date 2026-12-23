/**
 * Where a telescope is pointing, counting along as it swings. Filled in by
 * useSlew, so the spans are left empty here for it to write to.
 */
export default function Coordinates({ slew, className }) {
  return (
    <span className={className}>
      <span ref={slew.raRef} /> <span ref={slew.decRef} />
    </span>
  )
}
