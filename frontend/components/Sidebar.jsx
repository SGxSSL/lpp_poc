"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Flame, Info, Menu, PhoneCall, Users, UserSearch, X } from "lucide-react";

const NAV = [
  { name: "Call list", icon: PhoneCall, href: "/" },
  { name: "Leads", icon: UserSearch, href: "/leads" },
  { name: "Officers", icon: Users, href: "/officers" },
  { name: "Reports", icon: BarChart3, href: "/reports" },
  { name: "How scoring works", icon: Info, href: "/about" },
];

export default function Sidebar() {
  const [open, setOpen] = useState(false); // small screens only
  const pathname = usePathname();
  const current = NAV.findIndex(({ href }) => (href === "/" ? pathname === "/" : pathname.startsWith(href)));

  return (
    <header className="sticky top-0 z-30 on-deep bg-deep text-surface lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col">
      <div className="flex h-14 items-center justify-between px-4 lg:h-16 lg:px-5">
        <p className="flex items-center gap-2 font-display text-xl font-bold">
          <Flame size={22} aria-hidden="true" className="fill-hot-bright text-hot-bright" /> AI CRM
        </p>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="menu"
          aria-label={open ? "Close menu" : "Open menu"}
          className="grid size-11 place-items-center rounded-lg text-on-deep hover:bg-deep-raised lg:hidden"
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      <div id="menu" className={`${open ? "block" : "hidden"} lg:flex lg:flex-1 lg:flex-col lg:justify-between`}>
        <nav aria-label="Main" className="relative space-y-1 px-3 pb-3">
          {/* One highlight that slides between the items. Each item is 2.75rem high with a 0.25rem gap. */}
          {current >= 0 && (
            <div
              aria-hidden="true"
              className="absolute inset-x-3 top-0 h-11 rounded-lg bg-deep-raised transition-transform duration-300 ease-settle"
              style={{ transform: `translateY(${current * 3}rem)` }}
            />
          )}
          {NAV.map(({ name, icon: Icon, href }, index) => {
            const selected = index === current;
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                aria-current={selected ? "page" : undefined}
                className={`relative flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                  selected ? "text-surface" : "text-on-deep hover:text-surface"
                }`}
              >
                <Icon size={18} aria-hidden="true" className={selected ? "text-hot-bright" : ""} />
                {name}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 border-t border-deep-raised px-5 py-4">
          <div
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-deep-raised text-sm font-semibold text-surface"
          >
            SG
          </div>
          <div>
            <p className="text-sm font-medium">Saurabh Goyal</p>
            <p className="text-xs text-on-deep">Loan Officer</p>
          </div>
        </div>
      </div>
    </header>
  );
}
