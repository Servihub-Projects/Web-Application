import HeroSection from "./sections/hero";
import Categories from "./sections/categories";
import HowItWorks from "./sections/how-it-works";
import Features from "./sections/features";
import ProviderCTA from "./sections/provider-cta";
import { FAQ } from "./sections/faq";

export default function LandingPage() {
  return (
    <main>
      <HeroSection />
      <Categories />
      <HowItWorks />
      <Features />
      <ProviderCTA />
      <FAQ />
    </main>
  );
}
