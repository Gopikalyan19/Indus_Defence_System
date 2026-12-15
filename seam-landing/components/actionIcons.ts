import type { ComponentType, SVGProps } from "react";
import type { TrainingActionId } from "@/lib/prompts";
import { FeatherIcon, LightbulbIcon, ListIcon, QuizIcon, WrongAnswerIcon } from "./icons";

export const ACTION_ICONS: Record<TrainingActionId, ComponentType<SVGProps<SVGSVGElement>>> = {
  explain_concept: LightbulbIcon,
  explain_simpler: FeatherIcon,
  key_points: ListIcon,
  quiz_me: QuizIcon,
  explain_wrong_answer: WrongAnswerIcon,
};
