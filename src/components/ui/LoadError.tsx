export function LoadError() {
  return (
    <p role="alert" className="p-6">
      Couldn’t load your data. <button className="inline-flex items-center min-h-11 px-2 underline text-accent" onClick={() => window.location.reload()}>Reload</button>
    </p>
  )
}
