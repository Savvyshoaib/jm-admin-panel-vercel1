import { useParams } from "wouter";
import { RecommendationTemplate } from "@/components/whatsapp/RecommendationTemplate";
import { decodeRecommendation } from "@/lib/whatsappDelivery";
import logoMewsOne from "../../assets/images/mews-one-logo.png";

export function RecommendationPage() {
  const params = useParams<{ token: string }>();
  const page = decodeRecommendation(params.token ?? "");

  if (!page) {
    return (
      <main className="jm-share">
        <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 px-5 py-16">
          <img
            src={logoMewsOne}
            alt="Mews One — by Joseph Mews Property"
            className="h-16 w-auto max-w-[14rem] object-contain object-left"
          />
          <h1 className="font-serif text-4xl tracking-tight">This link is not a recommendation</h1>
          <p className="text-base leading-relaxed">
            The address is incomplete or has been changed. Ask your Joseph Mews
            consultant for the link from your call.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main>
      <RecommendationTemplate page={page} />
    </main>
  );
}
