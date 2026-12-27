use serde_json::json;
use std::process::ExitCode;

fn main() -> ExitCode {
    let args: Vec<_> = std::env::args().skip(1).collect();
    match solderbox_inventory::cli::run(&args) {
        Ok(mut response) => {
            response["ok"] = json!(true);
            response["version"] = json!(env!("CARGO_PKG_VERSION"));
            println!("{response}");
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("{}", json!({"ok":false, "error":error}));
            ExitCode::FAILURE
        }
    }
}
