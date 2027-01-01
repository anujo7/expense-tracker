export function LoadError() {
  return (
    <p role="alert" className="p-6">
      Couldn’t load your data. <button className="underline" onClick={() => window.location.reload()}>Reload</button>
    </p>
  )
}
