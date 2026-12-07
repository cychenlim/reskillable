import skills from "./skills.json" with { type: "json" };
import roles from "./roles.json" with { type: "json" };
import courses from "./courses.json" with { type: "json" };
import events from "./events.json" with { type: "json" };
import states from "./states.json" with { type: "json" };
import personas from "./personas.json" with { type: "json" };
import googleCourses from "./google-courses.json" with { type: "json" };

export const data = { skills, roles, courses, events, states, googleCourses };
export { personas };
