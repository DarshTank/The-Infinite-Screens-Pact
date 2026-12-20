"use client";

import { ExternalLink } from "lucide-react";
import { TitleCard } from "@/components/cinema/TitleCard";
import { PageFrame } from "@/components/pages/PageFrame";
import { MemberGate } from "@/components/shell/MemberGate";
import { LIST_NAME, PACT_PAIR, PEOPLE, SHARED_FAVOURITES } from "@/config/pact";
import { useSession } from "@/lib/session";

export default function PactPage() {
  return (
    <MemberGate>
      <Pact />
    </MemberGate>
  );
}

function Pact() {
  const { room, peopleByUid } = useSession();
  const uidOf = (id: string) => Object.entries(peopleByUid).find(([, p]) => p.id === id)?.[0];
  const shared = (title: string) => SHARED_FAVOURITES.some((f) => f.title === title);

  return (
    <PageFrame title="The Pact" chapter="Chapter Four: The Pact">
      <p className="max-w-xl text-celluloid-dim">
        {LIST_NAME}. Two people, one screen at a time, kept in step across any distance.
      </p>
      {PACT_PAIR.map((id) => {
        const p = PEOPLE[id];
        const uid = uidOf(id);
        const photo = uid ? room.members?.[uid]?.photoURL : undefined;
        const offset = uid ? room.agents?.[uid]?.userOffsetMs : undefined;
        return (
          <section key={id} className="mt-12">
            <div className="flex items-center gap-4">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photo}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="size-14 rounded-full object-cover grayscale-[35%]"
                />
              ) : (
                <div
                  aria-hidden
                  className="grid size-14 place-items-center rounded-full border border-rule font-display text-2xl text-celluloid-dim"
                >
                  {p.name[0]}
                </div>
              )}
              <div>
                <h2 className="font-display text-3xl">{p.name}</h2>
                <a
                  href={p.letterboxd.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-11 items-center gap-1 text-sm text-tungsten underline-offset-2 hover:underline"
                >
                  @{p.letterboxd.handle} on Letterboxd <ExternalLink size={12} aria-hidden />
                </a>
                {offset ? (
                  <p className="timecode text-xs text-celluloid-dim">
                    Personal offset {offset > 0 ? "+" : ""}
                    {(offset / 1000).toFixed(1)} s
                  </p>
                ) : null}
              </div>
            </div>
            <p className="label mt-6 text-[11px] text-celluloid-dim">Four favourites</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {p.favourites.map((f) => (
                <TitleCard key={f.title} film={f} shared={shared(f.title)} />
              ))}
            </div>
          </section>
        );
      })}
    </PageFrame>
  );
}
