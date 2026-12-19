//! Proves Cutoff's access rules with the Cedar Symbolic Compiler (AWS Cedar Analysis).
//!
//! Each property is written as a Cedar policy. "The app policies imply the property"
//! means every request the app allows, for every trip state the schema permits, also
//! satisfies the property. The solver (cvc5) either proves that or returns a
//! counterexample. The program exits non-zero if any proof fails.

use cedar_policy::{PolicySet, RequestEnv, Schema};
use cedar_policy_symcc::{
    solver::LocalSolver, CedarSymCompiler, CompiledPolicy, CompiledPolicySet, CompiledSchema,
};
use std::{fs, path::PathBuf, process::ExitCode, str::FromStr};

struct Property {
    /// Short claim shown in the output.
    claim: &'static str,
    /// Actions the claim covers.
    actions: &'static [&'static str],
    /// A permit policy that allows exactly the requests satisfying the claim.
    cedar: &'static str,
}

const TRIP_ACTIONS: &[&str] = &[
    "view",
    "edit",
    "step",
    "invite",
    "depart",
    "join",
    "assign",
    "take",
    "acknowledge",
    "report",
    "follow",
];
const MEMBER: &str =
    "principal == resource.owner || (resource has companion && principal == resource.companion)";

fn properties() -> Vec<Property> {
    vec![
        Property {
            claim: "Nothing is allowed on an expired or deleted trip",
            actions: TRIP_ACTIONS,
            cedar: "permit(principal, action, resource) when { resource.active };",
        },
        Property {
            claim: "Only the owner or the current companion can act on a trip (joining aside)",
            actions: &[
                "view", "edit", "step", "invite", "depart", "assign", "take", "acknowledge",
                "report", "follow",
            ],
            cedar: Box::leak(
                format!("permit(principal, action, resource) when {{ {MEMBER} }};").into_boxed_str(),
            ),
        },
        Property {
            claim: "Only someone who is not yet a member can join, and only into a free, valid slot",
            actions: &["join"],
            cedar: "permit(principal, action, resource) when { principal != resource.owner && !(resource has companion) && context.slotValid };",
        },
        Property {
            claim: "Only the owner can edit, invite, assign, take a task or move the practice clock",
            actions: &["edit", "invite", "assign", "take", "step"],
            cedar: "permit(principal, action, resource) when { principal == resource.owner };",
        },
        Property {
            claim: "Only the current holder can accept a task, and only from an up-to-date view",
            actions: &["acknowledge"],
            cedar: "permit(principal, action, resource) when { resource.actionOpen && resource has holder && principal == resource.holder && context.attemptedRevision == resource.revision && context.attemptedPhase == resource.phase };",
        },
        Property {
            claim: "A report needs the holder's acceptance of the current deadline; an old acceptance never counts",
            actions: &["report"],
            cedar: "permit(principal, action, resource) when { resource.actionOpen && resource has holder && principal == resource.holder && resource has ackHolder && resource.ackHolder == principal && resource.ackRevision == resource.revision && resource.ackPhase == resource.phase && resource.sameTerms && context.attemptedRevision == resource.revision && context.attemptedPhase == resource.phase && context.outcomeValid };",
        },
        Property {
            claim: "Follow-up is limited to the owner or a companion who made the report",
            actions: &["follow"],
            cedar: "permit(principal, action, resource) when { principal == resource.owner || (resource has reporter && principal == resource.reporter && resource has companion && principal == resource.companion) };",
        },
        Property {
            claim: "Nobody can read or change another person's account",
            actions: &["account", "create", "credentials"],
            cedar: "permit(principal, action, resource) when { principal == resource };",
        },
        Property {
            claim: "Changing credentials needs a fresh sign-in",
            actions: &["credentials"],
            cedar: "permit(principal, action, resource) when { context.fresh };",
        },
    ]
}

fn action_of(env: &RequestEnv) -> String {
    env.action().id().unescaped().to_string()
}

async fn solver() -> CedarSymCompiler<LocalSolver> {
    let local = LocalSolver::cvc5().unwrap_or_else(|e| {
        eprintln!("Could not start cvc5. Set CVC5 to the cvc5 1.3.1 executable. {e}");
        std::process::exit(2)
    });
    CedarSymCompiler::new(local).expect("symbolic compiler")
}

#[tokio::main]
async fn main() -> ExitCode {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../apps/api");
    let schema_src = fs::read_to_string(root.join("access.cedarschema")).expect("schema");
    let policy_src = fs::read_to_string(root.join("access.cedar")).expect("policies");
    let (schema, _) = Schema::from_cedarschema_str(&schema_src).expect("valid schema");
    let app = PolicySet::from_str(&policy_src).expect("valid policies");
    let compiled_schema = CompiledSchema::new(&schema).expect("complete schema");
    let envs: Vec<RequestEnv> = schema.request_envs().collect();
    let mut symcc = solver().await;
    let mut failures = 0;
    let mut checks = 0;

    println!(
        "Cedar Analysis · {} request shapes · Cedar 4.16.0 · symcc 0.10.0 · cvc5\n",
        envs.len()
    );

    for property in properties() {
        let prop = PolicySet::from_str(property.cedar).expect("property parses");
        let mut proven = true;
        for env in envs
            .iter()
            .filter(|e| property.actions.contains(&action_of(e).as_str()))
        {
            checks += 1;
            let app_c =
                CompiledPolicySet::compile(&app, env, &compiled_schema).expect("compile app");
            let prop_c =
                CompiledPolicySet::compile(&prop, env, &compiled_schema).expect("compile property");
            match symcc
                .check_implies_with_counterexample_opt(&app_c, &prop_c)
                .await
            {
                Ok(None) => {}
                Ok(Some(cex)) => {
                    proven = false;
                    println!("  counterexample for {}: {:?}", action_of(env), cex.request);
                }
                Err(e) => {
                    proven = false;
                    println!("  solver error for {}: {e}", action_of(env));
                }
            }
        }
        if !proven {
            failures += 1;
        }
        println!(
            "{} {}",
            if proven { "PROVED " } else { "FAILED " },
            property.claim
        );
    }

    // Robustness: no policy can raise an evaluation error for any well-typed request.
    let mut error_free = true;
    for env in &envs {
        for policy in app.policies() {
            checks += 1;
            let compiled =
                CompiledPolicy::compile(policy, env, &compiled_schema).expect("compile policy");
            if !symcc
                .check_never_errors_opt(&compiled)
                .await
                .unwrap_or(false)
            {
                error_free = false;
                println!("  policy {} can error for {}", policy.id(), action_of(env));
            }
        }
    }
    if !error_free {
        failures += 1;
    }
    println!(
        "{} No policy can fail with an evaluation error",
        if error_free { "PROVED " } else { "FAILED " }
    );

    // Non-vacuity: the rules are not simply "deny everything". Each trip action is reachable.
    let mut reachable = true;
    for env in envs
        .iter()
        .filter(|e| TRIP_ACTIONS.contains(&action_of(e).as_str()))
    {
        checks += 1;
        let app_c = CompiledPolicySet::compile(&app, env, &compiled_schema).expect("compile app");
        if symcc.check_always_denies_opt(&app_c).await.unwrap_or(true) {
            reachable = false;
            println!("  {} can never be allowed", action_of(env));
        }
    }
    if !reachable {
        failures += 1;
    }
    println!(
        "{} Every trip action is still possible for the right person",
        if reachable { "PROVED " } else { "FAILED " }
    );

    // Mutation check: weaken the stale-acceptance guard and confirm the prover catches it.
    let weakened = policy_src.replace("resource.ackRevision == resource.revision &&", "");
    let caught = if weakened == policy_src {
        false
    } else {
        let mutant = PolicySet::from_str(&weakened).expect("mutant parses");
        let report_prop = properties()
            .into_iter()
            .find(|p| p.actions == ["report"])
            .expect("report property");
        let prop = PolicySet::from_str(report_prop.cedar).expect("property parses");
        let env = envs
            .iter()
            .find(|e| action_of(e) == "report")
            .expect("report env");
        checks += 1;
        let mutant_c =
            CompiledPolicySet::compile(&mutant, env, &compiled_schema).expect("compile mutant");
        let prop_c =
            CompiledPolicySet::compile(&prop, env, &compiled_schema).expect("compile property");
        matches!(
            symcc
                .check_implies_with_counterexample_opt(&mutant_c, &prop_c)
                .await,
            Ok(Some(_))
        )
    };
    if !caught {
        failures += 1;
    }
    println!(
        "{} Removing the revision check from the report rule is caught with a counterexample",
        if caught { "CAUGHT " } else { "MISSED " }
    );

    println!("\n{checks} checks · {failures} failed");
    if failures == 0 {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    }
}
