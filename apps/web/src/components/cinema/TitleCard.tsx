import type { Film } from "@/config/pact";

/** A favourite as a typographic film card: title and year, no posters. */
export function TitleCard({ film, shared }: { film: Film; shared?: boolean }) {
  return (
    <article className="toplit flex aspect-[2/3] flex-col justify-between rounded-sm border border-rule p-4">
      <span className="label text-[10px] text-celluloid-dim">
        {shared ? "Shared favourite" : "Favourite"}
      </span>
      <div>
        <h4
          className={`font-display text-2xl leading-[1.05] ${shared ? "underline decoration-tungsten decoration-2 underline-offset-[6px]" : ""}`}
        >
          {film.title}
        </h4>
        <p className="timecode mt-3 text-sm text-celluloid-dim">{film.year}</p>
      </div>
    </article>
  );
}
