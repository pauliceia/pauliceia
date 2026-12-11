import Vue from "vue";
import Router from "vue-router";

import store from "@/store";
import routes from "@/router/routes";

Vue.use(Router);

const router = new Router({
  mode: "history",
  base: "/portal/",
  routes,
});

// Vue Router 3 rejects push() on guard redirects when callers omit .catch().
const originalPush = router.push.bind(router);
router.push = (location, onComplete, onAbort) => {
  if (onComplete || onAbort) {
    return originalPush(location, onComplete, onAbort);
  }
  return originalPush(location).catch((error) => {
    if (
      Router.isNavigationFailure(error, Router.NavigationFailureType.redirected)
    ) {
      return error;
    }
    return Promise.reject(error);
  });
};

/* === AUTHENTICATION LEVELS
 * auth: 'any' => any user
 * auth: 'editor' => editor user
 * auth: 'administrator' => administrator user
 */
router.beforeEach((to, from, next) => {
  if (
    (to.name === "Login" || to.name === "Register") &&
    store.state.auth.isUserLoggedIn
  ) {
    return next({
      path: "/dashboard",
    });
  }

  const requiresAdmin = to.matched.some((record) => record.meta.admin);
  const requiresAuth =
    requiresAdmin || to.matched.some((record) => record.meta.auth);

  if (requiresAuth) {
    if (!store.state.auth.isUserLoggedIn) {
      next({
        path: "/login",
        query: { redirect: to.fullPath },
      });
    } else if (
      requiresAdmin &&
      !(store.state.auth.user && store.state.auth.user.is_the_admin === true)
    ) {
      next({
        path: "/dashboard/home",
      });
    } else {
      next();
    }
  } else {
    next();
  }
});

export default router;
