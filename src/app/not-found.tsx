import Link from "next/link";
import { ArrowLeft, Home, Search } from "lucide-react";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";

export default function NotFound() {
  return (
    <>
      <Navbar />
      <main className="flex-1 bg-[#F7F9FF] text-[#171C31] py-20 px-4 sm:px-6">
        <div className="mx-auto max-w-xl rounded-3xl border border-[#E8ECF4] bg-white p-8 sm:p-10 text-center shadow-xs">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF1FF] text-[#3978F6]">
            <Search className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-4 text-xs font-bold uppercase tracking-wider text-[#3978F6]">
            404 — Page Not Found
          </p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight">
            We could not find that page
          </h1>
          <p className="mt-3 text-sm text-[#68738A] leading-relaxed">
            The link you followed may have moved or no longer exists. Explore Mera
            Vyapar&apos;s billing, GST, inventory, and reporting guides below.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full bg-[#171C31] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#252C49]"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              Go to Homepage
            </Link>
            <Link
              href="/features"
              className="inline-flex items-center gap-2 rounded-full border border-[#DCE3F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#171C31] hover:bg-[#F7F9FF]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Explore Features
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
